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
        <div>
          <p className="eyebrow">01 / PERSONAL WATCHLIST</p>
          <h1 className="page-title">Your wishlist<span className="signal-period">.</span></h1>
          <p className="muted">Track prices and compare retailers for your saved products.</p>
        </div>
        <Link className="text-link" to="/explore">Explore products <span aria-hidden="true">↗</span></Link>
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
        <>
        <div className="market-strip"><span><strong>{wishlist.data.items.length}</strong> saved products</span><span><strong>{wishlist.data.items.filter(item => item.hasPriceDrop).length}</strong> with price drops</span></div>
        <ul className="item-grid">
          {wishlist.data.items.map((item) => (
            <ItemCard key={item.productId} item={item} />
          ))}
        </ul>
        </>
      )}
    </main>
  );
}
