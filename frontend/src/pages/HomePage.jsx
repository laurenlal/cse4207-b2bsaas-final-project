import { useEffect } from "react";
import ItemCard from "../components/ItemCard";

export default function HomePage({ catalog, personal }) {
  const { wishlist, isSaved, toggle, storageError } = personal;

  useEffect(() => {
    document.title = "Wishlist | Best2Buy";
  }, []);

  return (
    <main className="page">
      <h1 className="page-title">Your wishlist</h1>

      {wishlist.status === "loading" && (
        <p className="muted">Loading your wishlist...</p>
      )}
      {wishlist.status === "error" && (
        <p className="error">
          Couldn&apos;t load your wishlist. Check that the API is running, then
          reload the page.
        </p>
      )}
      {storageError && <p role="alert">Changes are saved for this session only.</p>}
      {wishlist.status === "ready" && wishlist.data.items.length === 0 && <p className="muted">Your wishlist is empty. Add a tracked product below.</p>}
      {wishlist.status === "ready" && (
        <ul className="item-grid">
          {wishlist.data.items.map((item) => (
            <ItemCard key={item.productId} item={item} />
          ))}
        </ul>
      )}
      {catalog.status === "ready" && (
        <section className="wishlist-manager">
          <h2>Manage wishlist</h2>
          <p className="muted">Choose from products with current prices. Tracking continues for every product.</p>
          {catalog.data.items.map(item => (
            <label key={item.productId} className="wishlist-choice">
              <input type="checkbox" checked={isSaved(item.productId)} onChange={() => toggle(item.productId)} />
              {item.productName}
            </label>
          ))}
        </section>
      )}
    </main>
  );
}
