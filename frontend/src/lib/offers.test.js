import assert from "node:assert/strict";
import test from "node:test";
import { applyOfferView, compareRetailers, describePosition } from "./offers.js";

const offers = [
  { retailer: "Target", condition: "new", price: 110, listingId: "target-1" },
  { retailer: "Target", condition: "new", price: 100, listingId: "target-2" },
  { retailer: "Walmart", condition: "new", price: 90, listingId: "walmart" },
  { retailer: "Best Buy", condition: "new", price: 120, listingId: "best-buy" },
  {
    retailer: "Back Market",
    condition: "refurbished",
    price: 20,
    listingId: "refurb",
  },
  { retailer: "eBay", condition: "used", price: 10, listingId: "used" },
];

test("retailer benchmark uses each retailer's lowest new offer only", () => {
  const result = compareRetailers(offers);

  assert.equal(result.benchmark, 100);
  assert.deepEqual(
    result.retailers.map(({ retailer, price, difference }) => ({
      retailer,
      price,
      difference,
    })),
    [
      { retailer: "Walmart", price: 90, difference: -10 },
      { retailer: "Target", price: 100, difference: 0 },
      { retailer: "Best Buy", price: 120, difference: 20 },
    ],
  );
  assert.equal(
    result.retailers.find(({ retailer }) => retailer === "Target").offer
      .listingId,
    "target-2",
  );
});

test("retailer benchmark is empty when there are no new offers", () => {
  const result = compareRetailers(offers.slice(-2));

  assert.equal(result.benchmark, null);
  assert.deepEqual(result.retailers, []);
});

test("offer filters combine retailer, condition, and price bounds before sorting", () => {
  const result = applyOfferView(offers, {
    retailers: ["Target"],
    conditions: ["new"],
    min: 95,
    max: 110,
    sortDir: "desc",
  });

  assert.deepEqual(
    result.map(({ listingId }) => listingId),
    ["target-1", "target-2"],
  );
});

test("a price that has never changed is not described as its low", () => {
  const flat = { low: 599.99, median: 599.99, high: 599.99 };
  assert.deepEqual(describePosition(flat, 599.99), { text: "No price change yet", tone: "neutral" });
  const moving = { low: 500, median: 550, high: 600 };
  assert.equal(describePosition(moving, 500).text, "At its low");
});

test("a price equal to the median is described as at its median", () => {
  const stats = { low: 249.99, median: 298, high: 398 };
  assert.equal(describePosition(stats, 298).text, "At its median");
  assert.equal(describePosition(stats, 290).text, "Below its median");
  assert.equal(describePosition(stats, 320).text, "Above its median");
});
