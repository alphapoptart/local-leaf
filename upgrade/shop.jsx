function ShopHeader({ catalog, view, mode, go, select, location, count }) {
  const visit = (m) => {
    go("browse");
    select(m);
  };
  return (
    <header className="shopHeader">
      <div className="shopBar">
        <button
          className="shopWord"
          aria-label="Local leaf home"
          onClick={() => visit("products")}
        >
          <img alt="" width="35" height="35" src="/local-leaf/icon.svg" />
          local leaf
        </button>
        <nav className="leafModes" aria-label="Storefront">
          {[
            ["products", "Products"],
            ["bundles", "Bundles"],
            ["flyers", "Flyers"],
          ].map(([m, label]) => (
            <button
              key={m}
              aria-pressed={view === "browse" && mode === m}
              onClick={() => visit(m)}
            >
              {label}
            </button>
          ))}
          <button aria-pressed={view === "stores"} onClick={() => go("stores")}>
            Stores
          </button>
        </nav>
        <div className="shopActions">
          <button className="areaPick" onClick={location}>
            {B.createElement(kl, { size: 17 })}
            <span>{catalog.locationName}</span>
            {B.createElement(V1, { size: 14 })}
          </button>
          <button
            className="deskIcon"
            title="Recently viewed"
            aria-label="Recently viewed"
            onClick={() => go("recent")}
          >
            {B.createElement(ii, { size: 20 })}
          </button>
          <button
            className="deskIcon"
            title="Saved"
            aria-label="Saved"
            onClick={() => go("saved")}
          >
            {B.createElement(ci, { size: 21 })}
          </button>
          <button
            className="shopCart"
            aria-label={"Cart, " + count + " items"}
            onClick={() => go("cart")}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinejoin="round"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4.5 7.5h15l1 14h-17zM8.5 10V6a3.5 3.5 0 0 1 7 0v4" />
            </svg>
            {count > 0 && <small>{count}</small>}
          </button>
        </div>
      </div>
    </header>
  );
}
function FeaturePhoto({ open }) {
  return (
    <section className="still">
      <div>
        <span>Bundle deals</span>
        <h1>Mix &amp; match</h1>
        <p>Pick your products and see the bundle price.</p>
        <button onClick={open}>
          Explore bundles {B.createElement(an, { size: 17 })}
        </button>
      </div>
    </section>
  );
}
function MenuPhoto({ item, kind = "small" }) {
  const url = kv(item?.image_url);
  const [state, set] = B.useState({ url: null, loaded: false });
  const known = state.url === url,
    ready = known && state.loaded;
  const allowed = typeof url === "string" && /^https:\/\//i.test(url);
  const compact = kind === "small";
  return (
    <div
      className={
        "leafPhoto " +
        (compact ? "menuPhoto" : "fullPhoto") +
        (ready ? " ready" : "")
      }
    >
      {!ready && (
        <>
          <span aria-hidden="true" className="artBackdrop">
            {[
              "Flower",
              "Pre-Rolls",
              "Vapes",
              "Edibles",
              "Concentrates",
            ].includes(item.category)
              ? B.createElement(qf, { category: item.category })
              : B.createElement(Of, { size: 36 })}
          </span>
          {!compact && (
            <small className="artLabel">
              {allowed && !known ? "Loading photo…" : "Category illustration"}
            </small>
          )}
        </>
      )}
      {allowed && (!known || ready) && (
        <img
          key={url}
          className="product-photo"
          src={url}
          alt=""
          loading={kind === "detail" ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={(e) => set({ url, loaded: e.currentTarget.naturalWidth > 1 })}
          onError={() => set({ url, loaded: false })}
        />
      )}
    </div>
  );
}
