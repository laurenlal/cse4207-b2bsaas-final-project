"""Show why tracked listings do or don't match today's Google Shopping results.
Uses ONE SerpApi search. Run from backend/:

    python -m scripts.debug_matching switch-oled
    python -m scripts.debug_matching switch-oled "Nintendo Switch OLED Model console"   # try another query
"""
import sys
from collections import Counter

from dotenv import load_dotenv

load_dotenv()

from ingestion import matching  # noqa: E402
from ingestion.serpapi_client import fetch_shopping_results  # noqa: E402
from shared import database  # noqa: E402


def reason(result, product, listing):
    """First rule that rejects this result for this listing, or None if it matches."""
    source = matching.norm(result.get("source"))
    if not source or not source.startswith(matching.norm(listing["retailer"])):
        return "retailer"
    if matching.result_condition(result) != listing["condition"]:
        return "condition"
    title = (result.get("title") or "").lower()
    if not all(matching.norm(t) in matching.norm(title) for t in product.get("mustInclude", [])):
        return "mustInclude"
    if any(matching._has_word(title, w) for w in matching.DEFAULT_EXCLUDE + product.get("mustExclude", [])):
        return "excluded word"
    price = float(result["extracted_price"])
    if not product.get("minPrice", 0) <= price <= product.get("maxPrice", float("inf")):
        return "price range"
    return None


def main():
    pid = sys.argv[1] if len(sys.argv) > 1 else "switch-oled"
    product = database.get_product(pid)
    if not product:
        sys.exit(f"No product {pid!r}. Try one of: " + ", ".join(p["productId"] for p in database.get_products()))

    query = sys.argv[2] if len(sys.argv) > 2 else product["searchQuery"]
    results = fetch_shopping_results(query)
    print(f"Search {query!r}: {len(results)} results with a price\n")

    print("Sources returned (count):")
    for src, n in Counter(r.get("source") for r in results).most_common(20):
        print(f"   {n:>3}  {src}")

    print("\nSample results:")
    for r in results[:8]:
        print(f"   ${r['extracted_price']:<9} {str(r.get('source'))[:22]:<22} "
              f"cond={matching.result_condition(r):<11} {(r.get('title') or '')[:60]}")

    print("\nPer listing (why results were rejected):")
    for listing in product["listings"]:
        reasons = Counter(reason(r, product, listing) or "MATCH" for r in results)
        print(f"   {listing['listingId']:<42} " + ", ".join(f"{k}: {v}" for k, v in reasons.most_common()))

    print(f"\nRules: mustInclude={product.get('mustInclude')} "
          f"price {product.get('minPrice')}..{product.get('maxPrice')} mustExclude={product.get('mustExclude', [])}")


if __name__ == "__main__":
    main()
