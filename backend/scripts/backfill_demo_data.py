"""Fill gaps in price history with FAKE daily prices back to a start date, for demos.
Run from backend/:

    python -m scripts.backfill_demo_data              # dry run: shows what it would write
    python -m scripts.backfill_demo_data --write      # writes the fake rows
    python -m scripts.backfill_demo_data --delete     # removes every fake row again

Rules:
- One fake price per listing per day (15:00 UTC, about 9 AM Central), only on days
  where that listing has no real price. Real rows are never changed.
- Fake prices follow a small random walk anchored on the listing's own real prices.
  Listings with no real prices are based on the product's real new prices, adjusted
  for condition. The same inputs always give the same prices (seeded).
- Every fake row has source = "FAKE-BACKFILL", so --delete can find and remove them.
- Products whose trackingStartedAt is later than the start date are moved back to it
  (the old value is kept in trackingStartedAtBeforeBackfill and restored by --delete).
"""
import argparse
import random
import statistics
from datetime import date, datetime, time, timedelta, timezone

from boto3.dynamodb.conditions import Attr
from dotenv import load_dotenv

load_dotenv()

from shared import database  # noqa: E402  (after load_dotenv so AWS_REGION is set)

SOURCE = "FAKE-BACKFILL"
FAKE_HOUR_UTC = 15
CONDITION_FACTOR = {"new": 1.0, "refurbished": 0.85, "used": 0.7}


def fake_days(start, now):
    """Dates from start through the last day whose 15:00 UTC is already in the past."""
    last = now.date() if now.time() >= time(FAKE_HOUR_UTC) else now.date() - timedelta(days=1)
    d = start
    while d <= last:
        yield d
        d += timedelta(days=1)


def charm(price):
    """Round to a store-looking price ending in .99 (keeps very cheap items sane)."""
    return round(max(int(price) - 0.01, 1.99), 2) if price >= 3 else round(price, 2)


def plan_listing(product_id, listing, real_rows, fallback, days):
    """The fake rows to add for one listing."""
    real_by_day = {}
    for r in sorted(real_rows, key=lambda r: r["timestamp"]):
        real_by_day[r["timestamp"][:10]] = float(r["price"])

    rng = random.Random(f"{product_id}|{listing['listingId']}|backfill")
    real_prices = list(real_by_day.items())  # [(day, price)] oldest first
    if real_prices:
        anchor = real_prices[0][1]
    else:
        anchor = fallback * CONDITION_FACTOR.get(listing["condition"], 1.0) * rng.uniform(0.95, 1.05)

    rows, price = [], anchor
    for d in days:
        key = d.isoformat()
        if key in real_by_day:  # real data wins; the walk continues from it
            price = anchor = real_by_day[key]
            continue
        # Use the next real price ahead as the anchor too, so the walk lands near it.
        upcoming = next((p for day, p in real_prices if day > key), None)
        target = upcoming if upcoming is not None else anchor
        if rng.random() < 0.18:
            price *= rng.choice([0.92, 0.95, 1.04, 1.06])
        price += (target - price) * 0.25
        price = min(max(price, target * 0.85), target * 1.12)
        ts = datetime.combine(d, time(FAKE_HOUR_UTC), tzinfo=timezone.utc).isoformat()
        rows.append({"listingId": listing["listingId"], "timestamp": ts, "price": charm(price)})
    return rows


def backfill(start, write):
    now = datetime.now(timezone.utc)
    days = list(fake_days(start, now))
    since = datetime.combine(start, time(0), tzinfo=timezone.utc).isoformat()
    start_iso = datetime.combine(start, time(FAKE_HOUR_UTC), tzinfo=timezone.utc).isoformat()
    total = 0

    for product in database.get_products():
        pid = product["productId"]
        listings = product.get("listings", [])
        history = database.get_history([l["listingId"] for l in listings], since)
        real = {lid: [r for r in rows if r.get("source") != SOURCE] for lid, rows in history.items()}

        new_prices = [float(r["price"]) for l in listings if l["condition"] == "new" for r in real[l["listingId"]]]
        any_prices = [float(r["price"]) for rows in real.values() for r in rows]
        base = statistics.median(new_prices or any_prices) if (new_prices or any_prices) else None
        if base is None:
            print(f"{pid}: no real prices at all, skipped")
            continue

        print(f"\n{pid}")
        for listing in listings:
            planned = plan_listing(pid, listing, real[listing["listingId"]], base, days)
            total += len(planned)
            sample = ", ".join(f"{r['timestamp'][5:10]} ${r['price']}" for r in planned[:4])
            more = " ..." if len(planned) > 4 else ""
            print(f"   {listing['listingId']:<45} +{len(planned):>2} fake  {sample}{more}")
            if write:
                for r in planned:
                    database.put_observation(
                        r["listingId"], pid, r["timestamp"], r["price"],
                        url=listing.get("url"), source=SOURCE,
                    )

        started = product.get("trackingStartedAt")
        if started and started > start_iso:
            print(f"   trackingStartedAt {started[:10]} -> {start_iso[:10]}")
            if write:
                database.products_table().update_item(
                    Key={"productId": pid},
                    UpdateExpression="SET trackingStartedAtBeforeBackfill = if_not_exists("
                                     "trackingStartedAtBeforeBackfill, trackingStartedAt), "
                                     "trackingStartedAt = :t",
                    ExpressionAttributeValues={":t": start_iso},
                )

    verb = "Wrote" if write else "Would write"
    print(f"\n{verb} {total} fake rows (source={SOURCE}).")
    if not write:
        print("Dry run only. Add --write to save them.")


def delete_fakes():
    table = database.history_table()
    kwargs = {"FilterExpression": Attr("source").eq(SOURCE),
              "ProjectionExpression": "listingId, #t",
              "ExpressionAttributeNames": {"#t": "timestamp"}}
    removed = 0
    with table.batch_writer() as batch:
        while True:
            resp = table.scan(**kwargs)
            for item in resp["Items"]:
                batch.delete_item(Key={"listingId": item["listingId"], "timestamp": item["timestamp"]})
                removed += 1
            if "LastEvaluatedKey" not in resp:
                break
            kwargs["ExclusiveStartKey"] = resp["LastEvaluatedKey"]
    print(f"Deleted {removed} fake rows.")

    for product in database.get_products():
        old = product.get("trackingStartedAtBeforeBackfill")
        if old:
            database.products_table().update_item(
                Key={"productId": product["productId"]},
                UpdateExpression="SET trackingStartedAt = :t REMOVE trackingStartedAtBeforeBackfill",
                ExpressionAttributeValues={":t": old},
            )
            print(f"Restored {product['productId']} trackingStartedAt to {old[:10]}")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--start", default="2026-11-18", help="first day to fill (YYYY-MM-DD)")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--write", action="store_true", help="save the fake rows")
    group.add_argument("--delete", action="store_true", help="remove all fake rows")
    args = parser.parse_args()
    if args.delete:
        delete_fakes()
    else:
        backfill(date.fromisoformat(args.start), args.write)


if __name__ == "__main__":
    main()
