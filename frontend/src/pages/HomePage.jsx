import { useEffect } from "react";
import { Link } from "react-router-dom";
import ItemCard from "../components/ItemCard";

export default function HomePage({ personal }) {
  const { wishlist, storageError } = personal;

  useEffect(() => {
    document.title = "Wishlist | Best2Buy";
  }, []);

  return (
    <main className="page">
      <div className="page-heading">
        <h1 className="page-title">Your wishlist</h1>
        <Link className="text-link" to="/explore">Explore products</Link>
      </div>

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
      {wishlist.status === "ready" && wishlist.data.items.length === 0 && <p className="muted">Your wishlist is empty. Add a tracked product from Explore.</p>}
      {wishlist.status === "ready" && (
        <ul className="item-grid">
          {wishlist.data.items.map((item) => (
            <ItemCard key={item.productId} item={item} />
          ))}
        </ul>
      )}
    </main>
  );
}
