"""Find price rows that look fake or mismatched, and optionally remove them. Run from backend/:

    python -m scripts.clean_suspicious_prices                    # list only (no changes)
    python -m scripts.clean_suspicious_prices --delete           # back up, then delete them
    python -m scripts.clean_suspicious_prices --restore FILE     # put backed-up rows back

A row is flagged when:
- its source starts with "FAKE" (test rows from demos or backfills), or
- the listing has at least 4 prices and this price is below 60% of the listing's median,
  or above 1.67x it (usually a different product or a bundle that slipped past matching).
Every deleted row is first written to a JSON backup so --restore can undo it.
"""
import argparse
import json
import statistics
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

from shared import database  # noqa: E402  (after load_dotenv so AWS_REGION is set)

LOW, HIGH, MIN_ROWS = 0.6, 1.67, 4


def suspicious_rows():
    flagged = []
    for product in database.get_products():
        for listing in product.get("listings", []):
            rows = database.get_observations(listing["listingId"], "2000")
            real = [r for r in rows if not str(r.get("source", "")).startswith("FAKE")]
            median = statistics.median([float(r["price"]) for r in real]) if real else None
            for r in rows:
                price = float(r["price"])
                if str(r.get("source", "")).startswith("FAKE"):
                    reason = f"test row (source={r['source']})"
                elif len(real) >= MIN_ROWS and price < LOW * median:
                    reason = f"{price / median:.0%} of listing median ${median:.2f}"
                elif len(real) >= MIN_ROWS and price > HIGH * median:
                    reason = f"{price / median:.0%} of listing median ${median:.2f}"
                else:
                    continue
                flagged.append((r, reason))
    return flagged


def to_dynamo(row):
    return {k: Decimal(str(v)) if isinstance(v, float) else v for k, v in row.items() if v is not None}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--delete", action="store_true", help="back up and delete the flagged rows")
    group.add_argument("--restore", metavar="FILE", help="put rows from a backup file back")
    args = parser.parse_args()
    table = database.history_table()

    if args.restore:
        rows = json.loads(Path(args.restore).read_text())
        with table.batch_writer() as batch:
            for r in rows:
                batch.put_item(Item=to_dynamo(r))
        print(f"Restored {len(rows)} rows from {args.restore}")
        return

    flagged = suspicious_rows()
    for r, reason in flagged:
        title = (r.get("title") or "")[:50]
        print(f"{r['listingId']:<42} {r['timestamp'][:16]}  ${float(r['price']):>8.2f}  {reason}  {title}")
    print(f"\n{len(flagged)} suspicious rows.")

    if not args.delete:
        print("Nothing changed. Review the list, then add --delete to remove them.")
        return
    if not flagged:
        return
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
    backup = Path(f"removed_prices_{stamp}.json")
    backup.write_text(json.dumps([r for r, _ in flagged], indent=2))
    with table.batch_writer() as batch:
        for r, _ in flagged:
            batch.delete_item(Key={"listingId": r["listingId"], "timestamp": r["timestamp"]})
    print(f"Deleted {len(flagged)} rows. Backup: backend/{backup} "
          f"(undo with --restore {backup})")


if __name__ == "__main__":
    main()
