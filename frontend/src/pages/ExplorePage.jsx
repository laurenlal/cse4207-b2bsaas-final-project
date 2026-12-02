import { useEffect, useState } from "react";
import ItemCard from "../components/ItemCard";
import { filterCatalog } from "../lib/catalog";

export default function ExplorePage({ catalog, personal }) {
  const [query, setQuery] = useState("");
  const [membership, setMembership] = useState("all");
  const { isSaved, toggle, storageError } = personal;
  const items = catalog.data?.items ?? [];
  const visible = filterCatalog(items, query, membership, isSaved);

  useEffect(() => { document.title = "Explore | Best2Buy"; }, []);

  return (
    <main className="page">
      <p className="eyebrow">02 / PRODUCT DISCOVERY</p>
      <h1 className="page-title">Explore products<span className="signal-period">.</span></h1>
      <p className="muted">Browse tracked products with current prices and customize your wishlist.</p>
      {storageError && <p role="alert">Changes are saved for this session only.</p>}
      {catalog.status === "loading" && <p className="muted">Loading products...</p>}
      {catalog.status === "error" && <p className="error">Couldn&apos;t load products. Check that the API is running, then reload the page.</p>}
      {catalog.status === "ready" && <>
        <div className="explore-controls">
          <label className="explore-search">Search products or lowest-price retailer
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search products..." />
          </label>
          <label>Wishlist status
            <select value={membership} onChange={event => setMembership(event.target.value)}>
              <option value="all">All products</option>
              <option value="saved">In wishlist</option>
              <option value="unsaved">Not in wishlist</option>
            </select>
          </label>
        </div>
        <p className="muted explore-count" role="status">Showing {visible.length} of {items.length} products</p>
        {visible.length === 0 && <p className="muted">{items.length === 0 ? "No products with current prices are available yet." : "No products match your filters."}</p>}
        <ul className="item-grid">
          {visible.map(item => <ItemCard key={item.productId} item={item} action={
            <button type="button" className="wishlist-toggle" aria-pressed={isSaved(item.productId)} aria-label={`Wishlist: ${item.productName}`} onClick={() => toggle(item.productId)}>
              {isSaved(item.productId) ? "Remove from wishlist" : "Add to wishlist"}
            </button>
          } />)}
        </ul>
      </>}
    </main>
  );
}
