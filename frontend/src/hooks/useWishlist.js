import { useState } from "react";
import { readWishlist, selectWishlist, toggleWishlist, WISHLIST_KEY } from "../lib/wishlist";

export function useWishlist(catalog) {
  const [savedIds, setSavedIds] = useState(() => {
    try { return readWishlist(window.localStorage); } catch { return null; }
  });
  const [storageError, setStorageError] = useState(false);
  const items = catalog.data?.items ?? [];
  function toggle(productId) {
    if (catalog.status !== "ready") return;
    const next = toggleWishlist(savedIds, items, productId);
    setSavedIds(next);
    try { window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(next)); setStorageError(false); }
    catch { setStorageError(true); }
  }
  return {
    wishlist: catalog.status === "ready" ? { ...catalog, data: { ...catalog.data, items: selectWishlist(items, savedIds), count: selectWishlist(items, savedIds).length } } : catalog,
    isSaved: id => savedIds === null ? items.some(item => item.productId === id) : savedIds.includes(id),
    toggle,
    storageError,
  };
}
