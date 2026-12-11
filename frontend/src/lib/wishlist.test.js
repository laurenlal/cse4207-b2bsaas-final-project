import test from "node:test";
import assert from "node:assert/strict";
import { readWishlist, selectWishlist, toggleWishlist } from "./wishlist.js";
const items = [{ productId: "a" }, { productId: "b" }];
test("initial wishlist preserves existing behavior", () => {
  assert.equal(readWishlist({getItem: () => null}), null);
  assert.deepEqual(selectWishlist(items, null), items);
});
test("removing and restoring items never mutates catalog", () => {
  const ids = toggleWishlist(null, items, "a");
  assert.deepEqual(ids, ["b"]);
  assert.deepEqual(selectWishlist(items, ids), [items[1]]);
  assert.deepEqual(toggleWishlist(ids, items, "a"), ["b", "a"]);
  assert.equal(items.length, 2);
});
test("empty selection survives reload and unavailable IDs are retained", () => {
  assert.deepEqual(readWishlist({getItem: () => "[]"}), []);
  assert.deepEqual(selectWishlist(items, []), []);
  assert.deepEqual(toggleWishlist(["missing", "a"], items, "a"), ["missing"]);
});
test("invalid or inaccessible storage falls back safely", () => {
  assert.equal(readWishlist({getItem: () => "bad"}), null);
  assert.equal(readWishlist({getItem: () => {throw Error();}}), null);
});
