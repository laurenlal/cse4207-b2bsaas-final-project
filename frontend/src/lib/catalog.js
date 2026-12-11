export function filterCatalog(items, query, membership, isSaved) {
  const term = query.trim().toLowerCase();
  return items.filter(item => {
    const matches = [item.productName, item.lowestRetailer].some(value =>
      String(value ?? "").toLowerCase().includes(term));
    return matches && (membership === "all" ||
      (membership === "saved" ? isSaved(item.productId) : !isSaved(item.productId)));
  });
}
