import { useMemo, useState } from "react";
import {
  CONDITION_LABELS,
  applyOfferView,
  compareRetailers,
  parsePrice,
} from "../lib/offers";
import { formatPrice, formatWindow, formatShortDate } from "../lib/format";
import PriceTag from "./PriceTag";
import RangeBar from "./RangeBar";

function FilterButtons({ label, options, selected, onToggle, onClear }) {
  return (
    <fieldset className="control-group filter-group">
      <legend className="control-label">{label}</legend>
      <div className="chips">
        <button
          type="button"
          className="chip"
          aria-pressed={selected.length === 0}
          onClick={onClear}
        >
          All
        </button>
        {options.map((option) => (
          <button
            type="button"
            className="chip"
            aria-pressed={selected.includes(option.value)}
            key={option.value}
            onClick={() => onToggle(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function differenceLabel(difference) {
  if (difference === 0) return "At today's median";
  const amount = formatPrice(Math.abs(difference));
  return difference < 0
    ? `${amount} below today's median`
    : `${amount} above today's median`;
}

export default function OfferExplorer({ item, sortDir, onSortChange }) {
  const [retailerFilter, setRetailerFilter] = useState([]);
  const [conditionFilter, setConditionFilter] = useState([]);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  const retailers = useMemo(
    () =>
      [...new Set(item.offers.map((offer) => offer.retailer))]
        .sort((a, b) => a.localeCompare(b))
        .map((retailer) => ({ value: retailer, label: retailer })),
    [item.offers],
  );
  const conditions = Object.entries(CONDITION_LABELS).map(
    ([value, label]) => ({ value, label }),
  );
  const comparison = useMemo(
    () => compareRetailers(item.offers),
    [item.offers],
  );
  const offers = applyOfferView(item.offers, {
    retailers: retailerFilter,
    conditions: conditionFilter,
    min: parsePrice(minPrice),
    max: parsePrice(maxPrice),
    sortDir,
  });
  const hasFilters =
    retailerFilter.length > 0 ||
    conditionFilter.length > 0 ||
    minPrice !== "" ||
    maxPrice !== "";
  const windowLabel = formatWindow(item.trackingDays);

  const toggle = (values, setValues, value) =>
    setValues(
      values.includes(value)
        ? values.filter((entry) => entry !== value)
        : [...values, value],
    );
  const clearFilters = () => {
    setRetailerFilter([]);
    setConditionFilter([]);
    setMinPrice("");
    setMaxPrice("");
  };

  return (
    <>
      <section
        className="retailer-comparison"
        aria-labelledby="retailer-comparison-title"
      >
        <div className="comparison-heading">
          <div>
            <h2 id="retailer-comparison-title" className="section-title">
              Compare retailers
            </h2>
            <p className="muted">
              Each retailer is represented by its lowest current new offer, and
              the median is taken across those prices only. Refurbished and used
              prices are excluded.
            </p>
          </div>
          {comparison.benchmark !== null && (
            <p className="comparison-benchmark">
              Median of today&apos;s prices{" "}
              <strong>{formatPrice(comparison.benchmark)}</strong>
            </p>
          )}
        </div>

        {comparison.retailers.length === 0 ? (
          <p className="muted">No current new offers to compare.</p>
        ) : (
          <ul className="comparison-grid">
            {comparison.retailers.map(({ retailer, price, difference, offer }) => (
              <li className="comparison-card" key={retailer}>
                <span className="comparison-retailer">{retailer}</span>
                <PriceTag price={price} />
                <span
                  className={`comparison-difference${difference < 0 ? " tone-good" : ""}`}
                >
                  {differenceLabel(difference)}
                </span>
                {offer.url && (
                  <a
                    className="text-link comparison-link"
                    href={offer.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View retailer offer
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="offers" aria-labelledby="offers-title">
        <div className="offers-heading">
          <div>
            <h2 id="offers-title" className="section-title">
              All retailer offers
            </h2>
            <p className="muted">
              Current prices. Each bar shows that offer&apos;s own price range{" "}
              {windowLabel.toLowerCase()}.
            </p>
          </div>
          <button
            type="button"
            className="chip sort-button"
            aria-label={`Sort by price ${sortDir === "asc" ? "descending" : "ascending"}`}
            onClick={() => onSortChange(sortDir === "asc" ? "desc" : "asc")}
          >
            Price: {sortDir === "asc" ? "lowest first" : "highest first"}
          </button>
        </div>

        <div className="controls">
          <FilterButtons
            label="Retailer"
            options={retailers}
            selected={retailerFilter}
            onToggle={(value) => toggle(retailerFilter, setRetailerFilter, value)}
            onClear={() => setRetailerFilter([])}
          />
          <FilterButtons
            label="Condition"
            options={conditions}
            selected={conditionFilter}
            onToggle={(value) => toggle(conditionFilter, setConditionFilter, value)}
            onClear={() => setConditionFilter([])}
          />
          <div className="control-group">
            <label className="control-label" htmlFor="min-price">
              Minimum price
            </label>
            <div className="price-inputs">
              <span className="input-prefix" aria-hidden="true">
                $
              </span>
              <input
                id="min-price"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={minPrice}
                onChange={(event) => setMinPrice(event.target.value)}
                placeholder="Any"
              />
            </div>
          </div>
          <div className="control-group">
            <label className="control-label" htmlFor="max-price">
              Maximum price
            </label>
            <div className="price-inputs">
              <span className="input-prefix" aria-hidden="true">
                $
              </span>
              <input
                id="max-price"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={maxPrice}
                onChange={(event) => setMaxPrice(event.target.value)}
                placeholder="Any"
              />
            </div>
          </div>
          {hasFilters && (
            <button
              type="button"
              className="text-link clear"
              onClick={clearFilters}
            >
              Clear filters
            </button>
          )}
        </div>

        <p className="offer-count" aria-live="polite">
          {offers.length} {offers.length === 1 ? "offer" : "offers"}
        </p>
        {offers.length === 0 ? (
          <p className="empty muted">
            No offers match these filters. Try broadening your search.
          </p>
        ) : (
          <ul className="offer-list">
            {offers.map((offer) => (
              <li className="offer" key={offer.listingId}>
                <div className="offer-who">
                  <strong>{offer.retailer}</strong>
                  <span className={`condition condition-${offer.condition}`}>
                    {CONDITION_LABELS[offer.condition] ?? offer.condition}
                  </span>
                  {offer.condition === "new" &&
                    offer.price === item.stats.currentLowest.price && (
                      <span className="best-badge">Lowest new</span>
                    )}
                </div>
                <div className="offer-price">
                  <PriceTag price={offer.price} />
                  {offer.lastChange && (
                    <span className="was-price">
                      Was <del>{formatPrice(offer.lastChange.price)}</del> on{" "}
                      {formatShortDate(offer.lastChange.at)}
                    </span>
                  )}
                  {offer.isDrop && (
                    <span className="drop-badge">
                      Down {offer.change.dropPercent}% from{" "}
                      {formatPrice(offer.change.previousPrice)}
                    </span>
                  )}
                </div>
                <RangeBar
                  stats={offer.stats}
                  price={offer.price}
                  windowLabel={windowLabel}
                  legend={`Dot: today's price. Line: ${offer.retailer}'s own median.`}
                />
                {offer.url ? (
                  <a
                    className="button"
                    href={offer.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View at {offer.retailer}
                  </a>
                ) : (
                  <span className="muted">Retailer link unavailable</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
