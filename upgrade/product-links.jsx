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
let trulieveRequest,
  catalogTime = 0;
function getTrulieveLinks() {
  if (Date.now() - catalogTime > 300000) trulieveRequest = null;
  return (trulieveRequest ??= (async () => {
    catalogTime = Date.now();
    let slugs;
    if (
      location.hostname === "127.0.0.1" &&
      document.querySelector('meta[name="leaf-price"]')
    ) {
      const res = await fetch("/local-leaf/trulieve-index", {
        headers: { "X-Local-Leaf": "catalog" },
        signal: menuDeadline(13000),
        cache: "no-store",
        credentials: "omit",
      });
      if (!res.ok) throw Error("Unavailable");
      slugs = await res.json();
    } else {
      const r = await fetch("/local-leaf/data/trulieve-links.bin", {
        signal: menuDeadline(12000),
      });
      if (!r.ok) throw Error("Catalog unavailable");
      slugs = await new Response(
        r.body.pipeThrough(new DecompressionStream("gzip")),
      ).json();
    }
    if (
      !Array.isArray(slugs) ||
      !slugs.length ||
      slugs.some((x) => !/^[a-z0-9-]{1,220}$/.test(x))
    )
      throw Error("Invalid product links");
    const types = [
      ["Pre-rolls", /pre-?roll/],
      ["Flower", /flower|minis/],
      ["Vapes", /vape|cartridge|vaporiz|trupod/],
      ["Edibles", /gumm|edible|chocolate|chews/],
      ["Concentrates", /rosin|shatter|concentrate|crumble|live-resin/],
    ];
    return slugs.map((path) => ({
      path,
      label: path.replace(/-\d+$/, "").replaceAll("-", " "),
      category: types.find(([, rx]) => rx.test(path))?.[0] || "Other",
    }));
  })().catch((e) => {
    trulieveRequest = null;
    throw e;
  }));
}
function ReferenceRow({ item }) {
  const [result, set] = B.useState(null);
  const available =
    location.hostname === "127.0.0.1" &&
    document.querySelector('meta[name="leaf-price"]');
  B.useEffect(() => {
    if (!result?.cents) return;
    const expire = () => {
      if (Date.now() - Date.parse(result.at) >= 120000) set(null);
    };
    const timer = setTimeout(
      () => set(null),
      Math.max(0, 120000 - (Date.now() - Date.parse(result.at))),
    );
    document.addEventListener("visibilitychange", expire);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [result]);
  async function check() {
    set("loading");
    try {
      const r = await fetch("/local-leaf/reference-price/" + item.path, {
        cache: "no-store",
        credentials: "omit",
        signal: menuDeadline(30000),
        headers: { "X-Local-Leaf": "catalog" },
      });
      if (!r.ok) throw Error();
      const x = await r.json();
      if (
        x.slug !== item.path ||
        !Number.isSafeInteger(x.cents) ||
        x.cents <= 0 ||
        typeof x.title !== "string" ||
        !(Math.abs(Date.now() - Date.parse(x.at)) < 120000)
      )
        throw Error();
      set(x);
    } catch {
      set("failed");
    }
  }
  return (
    <div className="referenceRow">
      <a
        href={"https://www.trulieve.com/product/" + item.path}
        target="_blank"
        rel="noreferrer"
      >
        <span>
          <small>{item.category}</small>
          {result?.title || item.label}
        </span>
        <span>↗</span>
      </a>
      {available && (
        <div>
          <button disabled={result === "loading"} onClick={check}>
            {result === "loading"
              ? "Checking…"
              : result?.cents
                ? "Recheck"
                : "Check page price"}
          </button>
          <small role="status">
            {result?.cents
              ? "$" +
                (result.cents / 100).toFixed(2) +
                " · Reference only · " +
                formatClock(result.at)
              : result === "failed"
                ? "Price unavailable. Check the product page."
                : ""}
          </small>
        </div>
      )}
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
    tru = brand === "Trulieve",
    external = brand === "RISE" || brand === "AYR";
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
      if (tru) {
        const entries = await getTrulieveLinks();
        if (active) set(entries);
        return;
      }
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
  }, [store.id, url, attempt, tru, external]);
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
          {tru
            ? "Trulieve’s catalog spans multiple states. Page prices are for reference only. Confirm local availability and price with this store."
            : external
              ? "Open the official menu to see current prices and availability. The store may ask you to verify access."
              : "Names come from Curaleaf’s page links. Open a product to confirm its size, price and availability at this store."}
        </p>
        <RetailerLink store={store} />
        {external ? (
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
              {items.slice(0, limit).map((x) =>
                tru ? (
                  <ReferenceRow key={x.path} item={x} />
                ) : (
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
                ),
              )}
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
