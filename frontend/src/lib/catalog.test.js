import { test } from "node:test";
import assert from "node:assert/strict";
import { filterCatalog } from "./catalog.js";
const items = [{ productId: "a", productName: "Sony Headphones", lowestRetailer: "Target" }, { productId: "b", productName: "Apple iPad", lowestRetailer: "Best Buy" }, { productId: "c", productName: "New product" }];
const saved = id => id === "a";
test("search matches name or lowest retailer case-insensitively", () => {
  assert.deepEqual(filterCatalog(items, " SONY ", "all", saved), [items[0]]);
  assert.deepEqual(filterCatalog(items, "best buy", "all", saved), [items[1]]);
});
test("membership and search combine", () => {
  assert.deepEqual(filterCatalog(items, "sony", "unsaved", saved), []);
  assert.deepEqual(filterCatalog(items, "", "saved", saved), [items[0]]);
  assert.deepEqual(filterCatalog(items, "", "unsaved", saved), items.slice(1));
});
test("unfiltered catalog includes newly returned products and handles empty data", () => {
  assert.deepEqual(filterCatalog(items, "", "all", saved), items);
  assert.deepEqual(filterCatalog([], "", "all", saved), []);
});
