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
  return !!linkBrand(store);
}
function linkBrand(store) {
  if (linkedCatalog.pages.has(store.id)) return "Curaleaf";
  const url = retailerUrl(store) || "";
  if (url.startsWith("https://www.trulieve.com/dispensaries/florida/"))
    return "Trulieve";
  if (url.startsWith("https://ayrdispensaries.com/stores/")) return "AYR";
  if (
    url.startsWith("https://risecannabis.com/") &&
    url.endsWith("/medical-menu/")
  )
    return "RISE";
}
function productLinkAction(store) {
  const brand = linkBrand(store);
  if (brand === "Trulieve") return "Open Florida store options";
  return brand === "AYR"
    ? "Search the AYR menu"
    : brand === "RISE"
      ? "Browse RISE categories"
      : "Search " + brand + " product links";
}
function StoreShortcuts({ url, brand }) {
  const [text, set] = B.useState("");
  if (brand === "AYR") {
    const dest = new URL(url);
    dest.searchParams.set("dtche[path]", "products");
    dest.searchParams.set("dtche[search]", text.trim());
    return (
      <div className="storeShortcuts">
        <label>
          Search at this AYR store
          <input
            type="search"
            maxLength={120}
            placeholder="Product or brand"
            value={text}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {text.trim() && (
          <a href={dest.href} target="_blank" rel="noreferrer">
            Search on AYR ↗
          </a>
        )}
        <small>
          Opening the link shares your search with AYR. If the menu resets,
          enter the same search there.
        </small>
      </div>
    );
  }
  return (
    <div className="indexItems storeShortcuts">
      {Object.entries({
        Flower: "flower",
        "Pre-rolls": "pre-roll",
        Vapes: "vape",
        Edibles: "edible",
        Concentrates: "extract",
        Tinctures: "tincture",
        Topicals: "topical",
      }).map(([name, filter]) => {
        const dest = new URL(url);
        dest.searchParams.set("refinementList[root_types][]", filter);
        return (
          <a key={filter} href={dest.href} target="_blank" rel="noreferrer">
            {name}
            <span>↗</span>
          </a>
        );
      })}
    </div>
  );
}
function Verification({ store, brand }) {
  const supported =
    location.hostname === "127.0.0.1" &&
    document.querySelector('meta[name="leaf-verification"]') &&
    ["Trulieve", "Curaleaf"].includes(brand);
  const [state, show] = B.useState(""),
    [busy, setBusy] = B.useState(false);
  const labels = {
    open: "Complete any prompts in the store window. Keep it open, then test the reload.",
    closed: "No store window is open.",
    prompt: "The store is asking you to confirm again.",
    challenge: "The site requires a normal browser. Use the store menu link.",
    different: "Return to this Florida store’s original page before testing.",
    menu: "The menu stayed visible after reload. Prices have not been imported.",
    location:
      "The location page stayed visible after reload. Menu access is unconfirmed.",
    unknown: "The page could not be confirmed. Check the store window.",
    error: "The check is unavailable. Open the store menu directly.",
  };
  async function run(action) {
    setBusy(true);
    try {
      const r = await fetch(
        "/local-leaf/verification/" + action + "/" + store.id,
        {
          method: "POST",
          credentials: "omit",
          headers: { "X-Local-Leaf": "interactive" },
          signal: menuDeadline(45000),
        },
      );
      if (!r.ok) throw Error();
      show((await r.json()).state);
    } catch {
      show("error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="verifyStore">
      <RetailerLink store={store} />
      <details>
        <summary>Check whether verification lasts</summary>
        <p>
          Open the store menu, complete any prompts yourself, then reload that
          same tab. Confirm the address is {addressLabel(store)}. A successful
          reload only applies to that browser. It doesn’t connect an automatic
          price feed.
        </p>
        {supported && (
          <>
            <p>
              You can also test in a separate temporary window. Stay signed out.
              Closing it ends this session.
            </p>
            <div>
              <button disabled={busy} onClick={() => run("open")}>
                Open test window
              </button>
              <button disabled={busy} onClick={() => run("test")}>
                Test reload
              </button>
              <button disabled={busy} onClick={() => run("end")}>
                End test
              </button>
            </div>
            <small role="status">{busy ? "Please wait…" : labels[state]}</small>
          </>
        )}
      </details>
    </div>
  );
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
  const brand = linkBrand(store),
    external = brand !== "Curaleaf";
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
      if (external) return;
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
  }, [store.id, url, attempt, external]);
  const items = (data || []).filter(
    (x) =>
      (!category || category === x.category) &&
      (!query.trim() || matches(x.label + " " + x.category, query)),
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
            <small>
              {brand} · {external ? "Store menu" : "Product links"}
            </small>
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
          {external
            ? "Use the Florida store menu to confirm prices and availability."
            : "Product links do not confirm this store’s prices or stock."}
        </p>
        <Verification store={store} brand={brand} />
        {brand === "Trulieve" ? null : external ? (
          <StoreShortcuts url={url} brand={brand} />
        ) : data === null ? (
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
