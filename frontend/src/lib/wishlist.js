export const WISHLIST_KEY = "best2buy.wishlist.v1";

// null means the user has not customized the original all-products wishlist.
export function readWishlist(storage) {
  try {
    const raw = storage.getItem(WISHLIST_KEY);
    const value = raw === null ? null : JSON.parse(raw);
    return Array.isArray(value) && value.every(id => typeof id === "string")
      ? [...new Set(value)] : null;
  } catch {
    return null;
  }
}

export function selectWishlist(items, savedIds) {
  return savedIds === null ? items : items.filter(item => savedIds.includes(item.productId));
}

export function toggleWishlist(savedIds, items, productId) {
  const ids = savedIds ?? items.map(item => item.productId);
  return ids.includes(productId) ? ids.filter(id => id !== productId) : [...ids, productId];
}
