function retailerUrl(store) {
  const url = storeLinks[store.id] || store.menu_url;
  return typeof url === "string" &&
    /^https:\/\/(?:www\.)?(?:trulieve\.com\/(?:dispensaries|store)\/|risecannabis\.com\/dispensaries\/|ayrdispensaries\.com\/stores\/|curaleaf\.com\/shop\/florida\/|growhealthy\.com\/stores\/)/.test(
      url,
    )
    ? url
    : null;
}
function storeLinkLabel(store) {
  return store.id === "fl-0" ? "Check opening status" : "Store menu";
}
function RetailerLink({ store }) {
  const url = retailerUrl(store);
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {storeLinkLabel(store)} ↗
    </a>
  ) : null;
}
function productIndexEnabled(store) {
  return linkedCatalog.pages.has(store.id);
}
const browserIndex = linkedCatalog.createReader();
function ProductIndex({ store, close }) {
  const dialog = B.useRef(null);
  const [query, search] = B.useState(""),
    [category, select] = B.useState(""),
    [data, set] = B.useState(null),
    [attempt, retry] = B.useReducer((n) => n + 1, 0),
    [limit, more] = B.useState(30);
  const url = retailerUrl(store);
  B.useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  B.useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let active = true;
    set(null);
    async function load() {
      let body;
      if (
        location.hostname === "127.0.0.1" &&
        document.querySelector('meta[name="leaf-index"]')
      ) {
        const response = await fetch(
          "/local-leaf/product-index/" + encodeURIComponent(store.id),
          {
            signal: controller.signal,
            cache: "no-store",
            credentials: "omit",
            headers: { "X-Local-Leaf": "catalog" },
          },
        );
        if (!response.ok) throw Error("Unavailable");
        body = await response.json();
      } else body = await browserIndex(store.id);
      if (
        body.id !== store.id ||
        body.url !== url ||
        !Array.isArray(body.items) ||
        !body.items.length ||
        !body.items.every(
          (x) =>
            typeof x.category === "string" &&
            typeof x.label === "string" &&
            /^[a-z0-9-]+\/[a-z0-9-]+$/.test(x.path),
        )
      )
        throw Error("Invalid product index");
      if (active) set(body.items);
    }
    load()
      .catch(() => {
        if (active) set(false);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [store.id, url, attempt]);
  const items = (data || []).filter(
    (x) =>
      (!category || category === x.category) &&
      matches(x.label + " " + x.category, query),
  );
  return (
    <dialog
      className="indexSheet"
      ref={dialog}
      aria-labelledby="indexHead"
      onKeyDownCapture={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="indexBody">
        <div className="indexHead">
          <div>
            <small>Curaleaf · Product links</small>
            <h2 id="indexHead">{store.name}</h2>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close product links"
          >
            ×
          </button>
        </div>
        <span>{addressLabel(store)}</span>
        <p>
          Names come from Curaleaf’s page links. Open a product to confirm its
          size, price and availability at this store.
        </p>
        <RetailerLink store={store} />
        {data === null ? (
          <p role="status">Looking up product pages…</p>
        ) : data === false ? (
          <p role="status">
            Product links unavailable.{" "}
            <button onClick={retry}>Try again</button>
          </p>
        ) : (
          <>
            <div className="indexTools">
              <input
                value={query}
                type="search"
                aria-label="Search product links"
                placeholder="Search product links"
                onChange={(e) => {
                  search(e.target.value);
                  more(30);
                }}
              />
              <select
                value={category}
                aria-label="Product link category"
                onChange={(e) => {
                  select(e.target.value);
                  more(30);
                }}
              >
                <option value="">All categories</option>
                {[...new Set(data.map((x) => x.category))].sort().map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <small role="status">
              {items.length} of {data.length} product links
            </small>
            <div className="indexItems" key={category + "|" + query}>
              {!items.length && (
                <button
                  onClick={() => {
                    search("");
                    select("");
                  }}
                >
                  Clear search and category
                </button>
              )}
              {items.slice(0, limit).map((x) => (
                <a
                  href={url + "/" + x.path}
                  key={x.path}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>
                    <small>{x.category}</small>
                    {x.label}
                  </span>
                  <span aria-hidden="true">↗</span>
                </a>
              ))}
              {items.length > limit && (
                <button onClick={() => more((n) => n + 30)}>
                  Show {Math.min(30, items.length - limit)} more
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
