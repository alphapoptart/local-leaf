const addressLabel = (s) =>
  s.address.toLowerCase().includes(s.city.toLowerCase())
    ? s.address
    : s.address + ", " + s.city + ", FL";
const fold = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const matches = (s, q) =>
  q
    .trim()
    .split(/\s+/)
    .every((t) => fold(s).includes(fold(t)));
function readDirectory() {
  return fetch("/local-leaf/data/locations.json", {
    signal: menuDeadline(15000),
  })
    .then(async (r) => {
      if (!r.ok) throw Error("Directory unavailable");
      const rows = await r.json();
      if (
        !Array.isArray(rows) ||
        !rows.length ||
        rows.some(
          (d) =>
            !d.id ||
            !d.name ||
            !d.address ||
            !Number.isFinite(d.latitude) ||
            !Number.isFinite(d.longitude),
        )
      )
        throw Error("Invalid directory");
      return rows;
    })
    .catch(() => null);
}
let directoryRequest = readDirectory();
let catalogRequest;

async function menuData(slug) {
  if (slug === "florida" && typeof DecompressionStream === "function") {
    try {
      const file = await fetch("/local-leaf/data/menus.bin", {
        signal: menuDeadline(15000),
      });
      if (file.ok)
        return await new Response(
          file.body.pipeThrough(new DecompressionStream("gzip")),
        ).json();
    } catch {
      /* Legacy JSON is still available when a compressed file is missing or corrupt. */
    }
  }
  const file = await fetch("/local-leaf/data/" + slug + ".json", {
    signal: menuDeadline(15000),
  });
  if (!file.ok) throw Error("Catalog unavailable");
  return file.json();
}
async function readCatalog(slug) {
  if (!catalogRequest)
    catalogRequest = Promise.all([
      menuData(slug).catch(() => null),
      directoryRequest,
    ])
      .then(([data, stores]) => {
        if (
          !data ||
          ![data.dispensaries, data.products, data.deals].every(Array.isArray)
        ) {
          if (!stores) throw Error("No menu files");
          return {
            ...Lp({
              dispensaries: stores.map((d) => ({ ...d, deal_count: 0 })),
            }),
            archiveUnavailable: true,
          };
        }
        if (stores) {
          const indexed = new Map(data.dispensaries.map((x) => [x.id, x]));
          data.dispensaries = stores.map((d) => ({
            ...indexed.get(d.id),
            ...d,
          }));
        }
        return { ...Lp(data), directoryUnavailable: !stores };
      })
      .catch((e) => {
        catalogRequest = null;
        directoryRequest = readDirectory();
        throw e;
      });
  return catalogRequest;
}
function nearby(stores, origin, radius) {
  return stores
    .map((d) => ({ ...d, distance: qv(origin, d) }))
    .filter((d) => d.distance <= radius)
    .sort((a, b) => a.distance - b.distance);
}
function Radius({ radius, onChange }) {
  return (
    <select
      className="leafRadius"
      aria-label="Search radius"
      value={radius}
      onChange={(e) => onChange(+e.target.value)}
    >
      {[...new Set([...b0, radius])]
        .sort((a, b) => a - b)
        .map((n) => (
          <option value={n} key={n}>
            {n} miles
          </option>
        ))}
    </select>
  );
}
function Directory({
  stores,
  query,
  setQuery,
  radius,
  onChange,
  open,
  check,
  pending,
  selected,
  done,
  saved,
  toggle,
  ready,
}) {
  const [indexStore, showIndex] = B.useState(null);
  const results = stores.filter((d) =>
    matches([d.name, d.city, d.address, d.alias].join(" "), query),
  );
  return (
    <section className="directory">
      <div className="leafTools">
        <input
          type="search"
          aria-label="Search dispensaries"
          placeholder="Store, city or street"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Radius {...{ radius, onChange }} />
      </div>
      <p role="status">
        {ready
          ? results.length +
            " of " +
            stores.length +
            " dispensaries within " +
            radius +
            " miles · Nearest first"
          : "Loading dispensaries…"}
      </p>
      {ready && !results.length && (
        <p>
          {query ? (
            <button onClick={() => setQuery("")}>Clear search</button>
          ) : (
            "Try a larger radius or another location."
          )}
        </p>
      )}
      {indexStore && (
        <ProductIndex store={indexStore} close={() => showIndex(null)} />
      )}
      <div className="leafGrid">
        {results.map((d) => (
          <article key={d.id} className="placeCard" data-store={d.id}>
            <div className="leafRow">
              <b>{ni(d.distance)}</b>
              <button
                aria-label={"Save " + d.name}
                aria-pressed={saved.includes(d.id)}
                onClick={() => toggle(d.id, true)}
              >
                {B.createElement(ci, {
                  size: 19,
                  fill: saved.includes(d.id) ? "currentColor" : "none",
                })}
              </button>
            </div>
            <h3>{d.name}</h3>
            <small>
              {d.currentMenu
                ? whenChecked(d)
                : d.deal_count
                  ? selected.has(d.id) && !done?.has(d.id)
                    ? "Checking menu…"
                    : "Archived prices · Sep 19, 2026"
                  : selected.has(d.id) && !done?.has(d.id)
                    ? "Checking menu…"
                    : "No current menu"}
            </small>
            {d.alias && <small>{d.alias}</small>}
            {d.id === "fl-0" && (
              <small>
                RISE listed this store as coming soon on Dec 14. Check before
                visiting.
              </small>
            )}
            <p>
              {addressLabel(d)}
              {d.archived ? " · Archived location" : ""}
              {d.approximate ? " · Approximate pin" : ""}
            </p>
            <div className="leafRow">
              {menuSource(d.id) && !d.currentMenu && !selected.has(d.id) ? (
                <button onClick={() => check(d.id)}>Check prices</button>
              ) : d.deal_count ? (
                <button onClick={() => open(d.id)}>Browse listings →</button>
              ) : (
                <span>No prices listed</span>
              )}
              <a
                href={
                  retailerUrl(d) ||
                  d.menu_url ||
                  "https://www.google.com/maps/search/?api=1&query=" +
                    encodeURIComponent(d.address + ", " + d.city + ", FL")
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                {retailerUrl(d)
                  ? storeLinkLabel(d)
                  : d.menu_url
                    ? "Menu"
                    : "Map"}{" "}
                ↗
              </a>
            </div>
            {!!menuSource(d.id) &&
              selected.has(d.id) &&
              done?.has(d.id) &&
              !d.currentMenu &&
              !pending && (
                <button className="retryMenu" onClick={() => check(d.id)}>
                  Retry this menu
                </button>
              )}
            {productIndexEnabled(d) && (
              <button className="indexOpen" onClick={() => showIndex(d)}>
                Search Curaleaf product links →
              </button>
            )}
          </article>
        ))}
      </div>
      <p>
        Florida OMMU directory and store menus. Distances are approximate,
        measured in a straight line. Confirm hours with the store.
      </p>
    </section>
  );
}
// The export contains terms but no qualifying SKU list. Use narrow, store-specific rules.
function possibleMatch(detail, p) {
  const text = p.brand + " " + p.name,
    grams = p.package_size_grams;
  const weight = (n) => Math.abs(grams - n) < 0.06;
  const cart =
    p.category === "Vapes" &&
    /cart\b|cartridge/i.test(text) &&
    !/disposable|all.in.one/i.test(text);
  switch (detail) {
    case "&Shine vape carts":
      return cart && /&shine/i.test(text);
    case "RYTHM 1g live sauce carts":
    case "RYTHM 1g live resin carts":
      return (
        cart &&
        weight(1) &&
        /rythm/i.test(text) &&
        (detail.includes("sauce") ? /live sauce/i : /live resin/i).test(text)
      );
    case "RYTHM 3.5g flower":
    case "&Shine 3.5g flower":
    case "Good Green 3.5g flower":
    case "Phat Panda 3.5g":
      return (
        p.category === "Flower" &&
        weight(3.5) &&
        fold(text).includes(fold(detail.split(" 3.5")[0]))
      );
    case "&Shine 7g select grind":
      return /&shine/i.test(text) && weight(7) && /grind|ground/i.test(text);
    case "&Shine chews + chocolate bars":
      return /&shine/i.test(text) && /chew|chocolate bar/i.test(text);
    case "Beboe chews":
      return /beboe/i.test(text) && /chew/i.test(text);
    case "Dogwalkers .75g":
      return /dogwalkers/i.test(text) && weight(0.75);
    case "Dogwalkers minis":
      return /dogwalkers/i.test(text) && /mini/i.test(text);
    case "RISE 5pk prerolls":
      return (
        /\brise\b/i.test(p.name + " " + (p.brand === "RISE" ? p.brand : "")) &&
        p.category === "Pre-Rolls" &&
        p.pack_units === 5
      );
    case "RISE & Phat Panda 1g prerolls":
      return (
        (/\brise\b|phat panda/i.test(p.name) ||
          /^(rise|phat panda)$/i.test(p.brand)) &&
        weight(1) &&
        p.category === "Pre-Rolls" &&
        !(p.pack_units > 1)
      );
    case "Dr. Solomon's + RYTHM oil":
      return (
        /dr\.? solomon|rythm/i.test(text) &&
        /\boil\b/i.test(p.name) &&
        p.category !== "Vapes"
      );
    default:
      return false;
  }
}
function offersFor(records) {
  const stock = new Map(),
    offers = [];
  for (const { product: p, dispensary: d, deal } of records) {
    if (!deal.active || !["in_stock", "low_stock"].includes(p.inventory_status))
      continue;
    if (deal.offer?.units && deal.offer.total) offers.push({ deal, d });
    else if (!deal.offer) {
      if (!stock.has(d.id)) stock.set(d.id, []);
      stock.get(d.id).push({ ...p, singlePrice: deal.current_price });
    }
  }
  const current = [];
  for (const d of new Set(
    records.filter((x) => x.dispensary.currentMenu).map((x) => x.dispensary),
  )) {
    const items = stock.get(d.id) || [];
    for (const offer of d.bundles || [])
      current.push({
        ...offer,
        d,
        products: items.filter((p) => offer.ids.includes(p.id)),
      });
  }
  return current.concat(
    offers
      .flatMap(({ deal, d }) => {
        const { detail, headline } = deal.offer;
        const products = (stock.get(d.id) || []).filter((p) =>
          possibleMatch(detail, p),
        );
        return [...headline.matchAll(/(\d+) FOR \$(\d+(?:\.\d+)?)/gi)].map(
          ([, n, total]) => ({
            id: deal.id + "-" + n,
            d,
            products,
            n: +n,
            total: +total,
            detail,
            url: deal.source_url,
          }),
        );
      })
      .sort(
        (a, b) =>
          a.d.distance - b.d.distance || b.products.length - a.products.length,
      ),
  );
}

function specs(p) {
  const size =
    p.package_size ||
    (p.package_size_grams > 0 ? p.package_size_grams + " g" : "");
  const pack =
    p.pack_units > 1 && !/\b(pack|pk)\b/i.test(size)
      ? p.pack_units +
        " pack" +
        (p.pack_grams_each ? " × " + p.pack_grams_each + " g" : "")
      : "";
  return [
    size,
    pack,
    p.strain_type,
    p.shelf || p.category,
    p.thc_percent != null ? "THC " + p.thc_percent + "%" : "",
    p.cbd_percent != null ? "CBD " + p.cbd_percent + "%" : "",
  ].filter(Boolean);
}
function pickerText(p) {
  return [p.name, p.brand, p.category, ...specs(p)].join(" ");
}
function Picker({ offer, close, save, checking }) {
  const { products, n, total, detail, d } = offer;
  const [chosen, set] = B.useState([]),
    [query, search] = B.useState(""),
    ref = B.useRef(null);
  B.useEffect(() => {
    ref.current.showModal();
  }, []);
  const items = chosen
    .map((x) => products.find((p) => p.id === x.id))
    .filter(Boolean)
    .slice(0, n);
  const visible = products.filter((p) => matches(pickerText(p), query));
  return (
    <dialog
      className="picker"
      ref={ref}
      onClose={close}
      aria-label="Choose bundle products"
    >
      <div className="leafRow">
        <b>
          {n} for ${total}
        </b>
        <button onClick={close}>Close ×</button>
      </div>
      <h2>{detail}</h2>
      <small>{d.name}</small>
      {checking ? (
        <small role="status">Checking this offer…</small>
      ) : chosen.length !== items.length ? (
        <small role="alert">The menu changed. Review your selections.</small>
      ) : null}
      <p>
        {offer.verified
          ? "Products tagged by the store for this offer. Confirm repeat items with the store."
          : "Archived offer · Possible matches only. Confirm eligibility with the store."}
        {offer.terms && typeof offer.terms === "string" && " " + offer.terms}
      </p>
      <input
        type="search"
        placeholder="Search name, strain or size"
        aria-label="Find a product"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div className="pickList">
        {visible.map((p) => {
          const count = items.filter((x) => x.id === p.id).length;
          return (
            <div className="leafRow" key={p.id}>
              <MenuPhoto item={p} />
              <div className="pickInfo">
                <strong>{p.name}</strong>
                <div className="pickSpecs">
                  {specs(p).map((x) => (
                    <small key={x}>{x}</small>
                  ))}
                </div>
                {p.singlePrice > 0 && (
                  <small>
                    {money(Math.round(p.singlePrice * 100))} individually
                  </small>
                )}
              </div>
              <div className="stepControls">
                <button
                  disabled={!count}
                  aria-label={"Remove " + p.name}
                  onClick={() =>
                    set(
                      items.filter(
                        (x, i) =>
                          i !==
                          items.findIndex((current) => current.id === p.id),
                      ),
                    )
                  }
                >
                  −
                </button>
                <b>{count}</b>
                <button
                  aria-label={"Add " + p.name}
                  disabled={items.length === n}
                  onClick={() => set([...items, p])}
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
        {!visible.length && <p>No matching products.</p>}
      </div>
      <button
        className="leafCTA"
        disabled={checking || items.length !== n}
        onClick={() =>
          save({
            storeId: d.id,
            offerId: offer.verified ? offer.id : null,
            productIds: items.map((p) => p.id),
            store: d.name,
            detail,
            total,
            items: items.map((p) => [p.name, ...specs(p)].join(" · ")),
          })
        }
      >
        {items.length === n
          ? "Add bundle to cart · $" + total
          : items.length + " of " + n + " selected"}
      </button>
    </dialog>
  );
}
function Bundles({
  records,
  radius,
  onChange,
  save,
  loading,
  storeId,
  catalog,
}) {
  const [query, search] = B.useState(""),
    [picked, pick] = B.useState(null),
    [only, limit] = B.useState(false);
  const offers = B.useMemo(() => offersFor(records), [records]);
  const checking =
    picked &&
    catalog.feed.pending &&
    catalog.selected.has(picked.d.id) &&
    !catalog.feed.done?.has(picked.d.id);
  const active =
    picked &&
    (checking
      ? picked
      : offers.find((o) => o.id === picked.id && o.d.id === picked.d.id));
  const expired = !!(picked && !active && !checking);
  B.useEffect(() => {
    if (active && active !== picked && !checking) pick(active);
  }, [active, checking, picked]);
  const shown = offers.filter(
    (o) =>
      (!storeId || o.d.id === storeId) &&
      (!only || o.products.length) &&
      matches(
        [
          o.n + " for $" + o.total,
          o.detail,
          o.d.name,
          o.d.city,
          ...o.products.map(pickerText),
        ].join(" "),
        query,
      ),
  );
  return (
    <section className="bundles">
      <div className="leafTools">
        <input
          type="search"
          aria-label="Search bundles"
          placeholder="Search bundles"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <Radius {...{ radius, onChange }} />
      </div>
      <label>
        <input
          type="checkbox"
          checked={only}
          onChange={(e) => limit(e.target.checked)}
        />{" "}
        With matching products only
      </label>
      <p role="status">
        {loading
          ? "Loading offers…"
          : !shown.length && catalog.feed.pending
            ? "Checking for offers…"
            : shown.length +
              " bundles · " +
              new Set(shown.map((o) => o.d.id)).size +
              " dispensaries"}
      </p>
      {!loading && !catalog.feed.pending && !shown.length && (
        <p>Try another search or increase the distance.</p>
      )}
      <div className="leafGrid">
        {shown.map((o) => (
          <article key={o.id} className="bundleCard">
            {o.products.length > 0 && (
              <div className="bundlePhotos">
                {o.products
                  .filter(
                    (x, i, a) =>
                      x.image_url &&
                      a.findIndex((y) => y.image_url === x.image_url) === i,
                  )
                  .slice(0, 3)
                  .map((product) => (
                    <MenuPhoto item={product} key={product.id} />
                  ))}
              </div>
            )}
            <div className="leafRow">
              <strong>
                {o.n} for ${o.total}
              </strong>
              <b>${(o.total / o.n).toFixed(2)} each</b>
            </div>
            <small className={o.verified ? "sourceTag live" : "sourceTag"}>
              {o.verified ? whenChecked(o.d) : "Archived · Sep 19, 2026"}
            </small>
            <h3>{o.detail}</h3>
            <p>
              {o.d.name} · {ni(o.d.distance)}
            </p>
            {o.products.length ? (
              <button className="leafCTA" onClick={() => pick(o)}>
                Choose products ({o.products.length})
              </button>
            ) : (
              <a href={o.url} target="_blank" rel="noreferrer">
                No matches · Check offer ↗
              </a>
            )}
          </article>
        ))}
      </div>
      {expired && (
        <p role="alert">
          This offer is no longer available.{" "}
          <button onClick={() => pick(null)}>Dismiss</button>
        </p>
      )}
      {active && (
        <Picker
          key={active.id}
          offer={active}
          checking={checking}
          close={() => pick(null)}
          save={(plan) => {
            save(plan);
            pick(null);
          }}
        />
      )}
    </section>
  );
}

const money = (cents) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
function makeTrip(origin, stores, records, items, plans) {
  const groups = new Map();
  let missing = 0,
    unknown = 0;
  function add(store, line) {
    if (!store) {
      missing++;
      return;
    }
    if (!groups.has(store.id))
      groups.set(store.id, { store, lines: [], cents: 0 });
    const group = groups.get(store.id);
    group.lines.push(line);
    if (line.cents === null) unknown++;
    else group.cents += line.cents;
  }
  for (const item of items) {
    const record = records.get(item.productId);
    if (!record) {
      missing++;
      continue;
    }
    const { deal, product, dispensary } = record;
    const unit =
      deal.current_price > 0 ? Math.round(deal.current_price * 100) : null;
    add(dispensary, {
      product,
      unit,
      qty: item.quantity,
      cents: unit === null ? null : unit * item.quantity,
    });
  }
  plans.forEach((plan, index) => {
    const place = stores.find((d) => d.id === plan.storeId);
    const fresh = place?.bundles?.find((o) => o.id === plan.offerId);
    const valid =
      (!plan.offerId && !place?.currentMenu) ||
      (fresh &&
        plan.productIds?.length === fresh.n &&
        plan.productIds.every((id) => fresh.ids.includes(id)));
    const amount = valid
      ? Math.round((fresh?.total ?? plan.total) * 100)
      : null;
    add(
      stores.find(
        (s) =>
          s.id === plan.storeId || (!plan.storeId && s.name === plan.store),
      ),
      { plan, index, cents: amount },
    );
  });
  const stops = [];
  let start = origin;
  while (groups.size) {
    let best = null,
      mi = Infinity;
    for (const group of groups.values()) {
      const distance = qv(start, group.store);
      if (distance < mi) {
        best = group;
        mi = distance;
      }
    }
    if (!best) {
      missing += groups.size;
      break;
    }
    stops.push({ ...best, mi });
    start = best.store;
    groups.delete(start.id);
  }
  return {
    stops,
    missing,
    unknown,
    cents: stops.reduce((sum, g) => sum + g.cents, 0),
  };
}
function mapLink(origin, destinations, provider) {
  const point = (s) => [s.latitude, s.longitude].join(",");
  const target = (s) =>
    s.address && /\d/.test(s.address) ? addressLabel(s) : point(s);

  if (provider === "Apple Maps") {
    const params = new URLSearchParams({ mode: "driving" });
    if (origin) params.set("source", target(origin));
    for (const stop of destinations.slice(0, -1))
      params.append("waypoint", target(stop));
    params.set("destination", target(destinations.at(-1)));
    return (
      "https://maps.apple.com/directions?" +
      params.toString().replaceAll("+", "%20")
    );
  }
  const params = new URLSearchParams({
    api: "1",
    travelmode: "driving",
    destination: target(destinations.at(-1)),
  });
  if (origin)
    params.set("origin", origin.address ? target(origin) : point(origin));
  if (destinations.length > 1)
    params.set("waypoints", destinations.slice(0, -1).map(target).join("|"));
  return "https://www.google.com/maps/dir/?" + params;
}
function Trip({
  catalog,
  records,
  items,
  plans,
  update,
  quantity,
  clear,
  removeMissing,
  change,
  view,
}) {
  const { origin, locationName, snapshot, radius, locationSource } = catalog;
  const [provider, setProvider] = eu("leaf:maps", "Apple Maps", (x) =>
    x === "Google Maps" ? x : "Apple Maps",
  );
  if (!snapshot)
    return (
      <p role="status">Waiting for the menu snapshot to price your cart…</p>
    );
  if (
    catalog.feed.pending &&
    (items.some((i) =>
      i.storeId
        ? catalog.selected.has(i.storeId) && !catalog.feed.done?.has(i.storeId)
        : /^(gf|live)-/.test(i.productId),
    ) ||
      plans.some(
        (p) =>
          catalog.selected.has(p.storeId) && !catalog.feed.done?.has(p.storeId),
      ))
  )
    return <p role="status">Checking cart prices and bundle eligibility…</p>;
  const stores = snapshot.dispensaries;
  const { stops, missing, unknown, cents } = makeTrip(
    origin,
    stores,
    records,
    items,
    plans,
  );

  const archivedCents = stops
    .filter((x) => !x.store.currentMenu)
    .reduce((n, x) => n + x.cents, 0);
  const partialCents = stops
    .filter((x) => x.store.partial)
    .reduce((n, x) => n + x.cents, 0);
  const start = locationSource === "gps" ? null : origin;
  const links = [];
  const chunk = provider === "Apple Maps" ? 10 : 4;
  for (let i = 0; i < stops.length; i += chunk) {
    const part = stops.slice(i, i + chunk).map((x) => x.store);
    links.push(
      <a
        key={i}
        className="leafCTA"
        target="_blank"
        rel="noreferrer"
        href={mapLink(i ? stops[i - 1].store : start, part, provider)}
      >
        {stops.length <= chunk
          ? "Open route in " + provider
          : "Directions · stops " + (i + 1) + "–" + (i + part.length)}{" "}
        ↗
      </a>,
    );
  }
  return (
    <section className="trip">
      <div className="tripHead">
        <div className="leafRow">
          <div>
            <small>
              {missing || unknown ? "Priced items only" : "Estimated total"} ·{" "}
              {stops.length} {stops.length === 1 ? "stop" : "stops"}
            </small>
            <h2 aria-live="polite">{money(cents)}</h2>
            {!!archivedCents && (
              <small>Includes {money(archivedCents)} at archived prices</small>
            )}
            {!!partialCents && (
              <small>
                {money(partialCents)} from PotBot · Confirm at the store
              </small>
            )}
          </div>
          <button onClick={clear}>Clear cart</button>
        </div>
        <div className="leafRow">
          <span>From {locationName}</span>
          <button onClick={change}>Change start</button>
        </div>
        <div className="mapChoice" role="group" aria-label="Directions app">
          {["Apple Maps", "Google Maps"].map((name) => (
            <button
              key={name}
              aria-pressed={provider === name}
              onClick={() => setProvider(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="tripLinks">{links}</div>
        <small>
          Nearest stop first by straight-line distance. Your maps app calculates
          driving directions. Only route locations are shared when you open a
          link.
        </small>
      </div>
      <p>
        Connected menus refresh on open. Other estimates use Sep 19, 2026
        prices. Confirm stock, bundle eligibility and final prices with each
        store. Taxes and fees excluded.
      </p>
      {!!(missing || unknown) && (
        <p role="alert">
          {missing + unknown} unpriced or unavailable selections excluded from
          your estimate.{" "}
          {!!missing && (
            <button
              onClick={() => {
                removeMissing();
                update(
                  plans.filter((p) =>
                    stores.some(
                      (d) =>
                        d.id === p.storeId ||
                        (!p.storeId && d.name === p.store),
                    ),
                  ),
                );
              }}
            >
              Remove unavailable
            </button>
          )}
        </p>
      )}

      {items
        .filter((i) => !records.has(i.productId))
        .map((i) => (
          <article key={i.productId} className="tripStop">
            <h3>{i.name || "Saved item"}</h3>
            <p>
              {i.store} · Quantity {i.quantity} · Price unavailable
            </p>
            <button onClick={() => quantity(i.productId, 0)}>
              Remove item
            </button>
          </article>
        ))}
      {stops.map(({ store, lines, cents: cost, mi }, index) => (
        <article key={store.id} className="tripStop">
          <div className="leafRow">
            <b className="stopNumber">{index + 1}</b>
            <h3>{store.name}</h3>
            <strong>{money(cost)}</strong>
          </div>
          <p>
            {addressLabel(store)} · {whenChecked(store)}{" "}
            <RetailerLink store={store} />
          </p>
          <div className="leafRow">
            <small>
              {ni(mi)} from {index ? "previous stop" : "start"}
              {store.distance > radius ? " · Outside radius" : ""}
            </small>
            <a
              href={mapLink(
                index ? stops[index - 1].store : start,
                [store],
                provider,
              )}
              target="_blank"
              rel="noreferrer"
            >
              {provider} ↗
            </a>
          </div>
          {lines.map((line) =>
            line.plan ? (
              <div key={"bundle" + line.index} className="tripLine">
                <div className="leafRow">
                  <b>{line.plan.detail} · Bundle</b>
                  <strong>
                    {line.cents === null ? "Recheck offer" : money(line.cents)}
                  </strong>
                </div>
                {Object.entries(
                  line.plan.items.reduce((counts, name) => {
                    counts[name] = (counts[name] || 0) + 1;
                    return counts;
                  }, Object.create(null)),
                ).map(([name, n]) => (
                  <p key={name}>
                    {n} × {name}
                  </p>
                ))}
                <button
                  onClick={() =>
                    update(plans.filter((_, i) => i !== line.index))
                  }
                >
                  Remove bundle
                </button>
              </div>
            ) : (
              <div key={line.product.id} className="tripLine">
                <div className="leafRow">
                  <button onClick={() => view({ product: line.product })}>
                    {line.product.name}
                  </button>
                  <strong>
                    {line.cents === null ? "Unpriced" : money(line.cents)}
                  </strong>
                </div>
                <div className="leafRow">
                  <span>
                    {[
                      line.product.package_size,
                      line.unit === null ? "" : money(line.unit) + " each",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <div className="leafRow">
                    <button
                      aria-label={"Decrease " + line.product.name}
                      onClick={() => quantity(line.product.id, line.qty - 1)}
                    >
                      −
                    </button>
                    {line.qty}
                    <button
                      disabled={line.qty >= 99}
                      aria-label={"Increase " + line.product.name}
                      onClick={() => quantity(line.product.id, line.qty + 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
                <button onClick={() => quantity(line.product.id, 0)}>
                  Remove item
                </button>
              </div>
            ),
          )}
        </article>
      ))}
    </section>
  );
}

const searchIndex = new WeakMap();
function indexRecord({ deal: z, product: y, dispensary: o }) {
  let cached = searchIndex.get(y);
  if (cached) return cached;
  const text = D0(
    [
      y.name,
      y.brand,
      y.category,
      y.shelf,
      y.subcategory,
      y.strain_type,
      y.package_size,
      z.deal_type,
      z.deal_text,
      z.offer?.headline,
      z.offer?.label,
      z.offer?.kind,
      z.offer?.flags?.join(" "),
      z.offer?.units ? z.offer.units + " for " + (z.offer.total ?? "") : "",
      o.name,
      o.city,
      o.alias,
    ]
      .filter(Boolean)
      .join(" "),
  );
  const entry = { text, folded: text.replace(/[^a-z0-9]/g, "") };
  searchIndex.set(y, entry);
  return entry;
}
function useSearchIndex(records, ready) {
  B.useEffect(() => {
    if (!ready || !window.requestIdleCallback) return;
    let index = 0,
      job;
    const work = (time) => {
      while (index < records.length && time.timeRemaining() > 3)
        indexRecord(records[index++]);
      if (index < records.length) job = requestIdleCallback(work);
    };
    job = requestIdleCallback(work);
    return () => cancelIdleCallback(job);
  }, [records, ready]);
}
function matchesQuery(index, query) {
  const terms = (query.searchTerms ??= query.terms.map((term) => [
    term,
    fold(term),
  ]));
  return terms.every(([term, compact]) => {
    if (
      ap(index.text, term) === false &&
      (!compact || !index.folded.includes(compact))
    )
      return false;
    if (/^(rise|ayr|muv|fluent|curaleaf|trulieve|goldflower)$/.test(term)) {
      return index.text.split(/[^a-z0-9]+/).includes(term);
    }
    return compact.length >= 2 || ap(index.text, term);
  });
}
