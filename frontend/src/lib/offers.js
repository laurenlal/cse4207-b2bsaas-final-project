export const CONDITION_ORDER = ["new", "refurbished", "used"];
export const CONDITION_LABELS = {
  new: "New",
  refurbished: "Refurbished",
  used: "Used",
};

export function parsePrice(text) {
  const value = Number.parseFloat(text);
  return Number.isFinite(value) ? value : null;
}

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

export function compareRetailers(offers) {
  const lowestByRetailer = new Map();
  for (const offer of offers) {
    if (
      offer.condition !== "new" ||
      !Number.isFinite(offer.price) ||
      !offer.retailer
    ) {
      continue;
    }

    const current = lowestByRetailer.get(offer.retailer);
    if (!current || offer.price < current.price) {
      lowestByRetailer.set(offer.retailer, offer);
    }
  }

  const retailers = [...lowestByRetailer.entries()]
    .map(([retailer, offer]) => ({ retailer, price: offer.price, offer }))
    .sort(
      (a, b) =>
        a.price - b.price || a.retailer.localeCompare(b.retailer),
    );
  const benchmark = median(retailers.map(({ price }) => price));

  return {
    benchmark,
    retailers: retailers.map((retailer) => ({
      ...retailer,
      difference: benchmark === null ? null : retailer.price - benchmark,
    })),
  };
}

// Where a price sits between a low and a high, from 0 (the low) to 1 (the high).
export function rangePosition({ low, high }, price) {
  const span = high - low;
  if (span <= 0) return 0.5;
  return Math.min(Math.max((price - low) / span, 0), 1);
}

// Plain-language description of a price relative to its range.
export function describePosition(stats, price) {
  // One flat price so far: "At its low" would be misleading.
  if (stats.high <= stats.low) return { text: "No price change yet", tone: "neutral" };
  if (price <= stats.low) return { text: "At its low", tone: "good" };

  const position = rangePosition(stats, price);
  if (position < 0.25) return { text: "Near its low", tone: "good" };
  if (position > 0.75) return { text: "Near its high", tone: "high" };
  // Within a cent of the median counts as at it, so an exact tie isn't called "above".
  if (Math.abs(price - stats.median) < 0.01) return { text: "At its median", tone: "neutral" };
  if (price < stats.median) return { text: "Below its median", tone: "good" };
  return { text: "Above its median", tone: "neutral" };
}

// Empty retailers/conditions arrays mean "no filter". min/max are numbers or null.
export function applyOfferView(
  offers,
  { retailers, conditions, min, max, sortDir },
) {
  const direction = sortDir === "desc" ? -1 : 1;

  return offers
    .filter(
      (offer) => retailers.length === 0 || retailers.includes(offer.retailer),
    )
    .filter(
      (offer) =>
        conditions.length === 0 || conditions.includes(offer.condition),
    )
    .filter((offer) => min === null || offer.price >= min)
    .filter((offer) => max === null || offer.price <= max)
    .sort(
      (a, b) =>
        direction * (a.price - b.price) || a.retailer.localeCompare(b.retailer),
    );
}
