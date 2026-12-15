// Public store numbers published on Goldflower's Florida location cards.
const goldStores = {
  398039: 46,
  367238: 39,
  "fl-66": 277,
  357627: 323,
  "fl-18": 419,
  "fl-89": 45,
  367240: 35,
  398038: 44,
  "fl-28": 41,
  367241: 37,
  "fl-30": 293,
  398040: 43,
  367242: 38,
  367243: 40,
  "fl-41": 278,
  367244: 36,
  "fl-63": 276,
};
const archiveDate = "Sep 19, 2026";
const formatClock = (time) =>
  new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const whenChecked = (d) =>
  d?.currentMenu
    ? "Checked " + formatClock(d.last_refreshed)
    : "Archive · Sep 19";
const menuCategories = {
  "Premium Flower": "Flower",
  "Vape Pens": "Vapes",
  Vapes: "Vapes",
  Prerolls: "Pre-Rolls",
  "Pre-Rolls": "Pre-Rolls",
  "Pre Rolls": "Pre-Rolls",
  Tinctures: "Oral",
  Capsules: "Oral",
  "Flower Roll": "Pre-Rolls",
  Vaporizers: "Vapes",
  Flower: "Flower",
  Edibles: "Edibles",
  Concentrates: "Concentrates",
  Oral: "Oral",
};

function menuSource(id) {
  return menuSources[id] || (goldStores[id] && ["gold", goldStores[id]]);
}
const sweedHosts = {
  muv: "web-ui-production.sweedpos.com/_api/proxy",
  fluent: "shop.getfluent.com/_api",
  gold: "web-ui-prime.sweedpos.com/_api/proxy",
};
async function loadMenu(store, signal) {
  const [provider, code, url] = menuSource(store.id);
  const location = { ...store, menu_url: url || store.menu_url };
  return sweedHosts[provider]
    ? sweedMenu(location, signal, provider, code)
    : dovetailMenu(location, signal, provider, code);
}
async function dovetailMenu(store, signal, provider, code) {
  const jungle = provider === "jungle";
  const url = new URL(
    "/wp-json/dovetail-api/v1/products",
    jungle ? "https://jungleboysflorida.com" : "https://cookiesflorida.co",
  );
  const items = new Map(),
    promos = new Map();
  let pages = 1,
    received = 0,
    total;
  for (let page = 1; page <= pages; page++) {
    url.search = new URLSearchParams({
      page,
      perpage: 100,
      orderby: jungle ? "popular" : "menu_setting",
      order: jungle ? "desc" : "asc",
      retailer: code,
      menutype: "medical",
      repository: "dutchie_plus",
      dovetail: 1,
    });
    const res = await fetch(url, {
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    });
    if (!res.ok) throw Error("Menu HTTP " + res.status);
    const data = await res.json();
    if (
      !Array.isArray(data.results) ||
      data.page !== page ||
      !Number.isInteger(data.total) ||
      !Number.isInteger(data.pages) ||
      data.pages > 25 ||
      data.pages < 0
    )
      throw Error("Invalid catalog");
    pages = data.pages;
    total = data.total;
    received += data.results.length;
    for (const p of data.results) {
      const lab = (x) =>
        x?.range?.length === 1 ? { unitAbbr: x.unit, value: x.range } : null;
      const variants = p.variants
        .map((v) => {
          const size = String(v.option || v.name)
            .trim()
            .toLowerCase();
          const grams =
            { "1/8oz": 3.5, "1/4oz": 7, "1/2oz": 14, "1oz": 28 }[size] ??
            (size.match(/^([0-9.]+)\s*g$/) ? parseFloat(size) : null);
          const tags = (p.specials || []).filter(
            (t) =>
              t.id &&
              typeof t.name === "string" &&
              (v.special_ids?.includes(t.id) ||
                (!v.special_ids?.length &&
                  p.variants.length === 1 &&
                  t.type === "SALE" &&
                  v.price < v.regular_price)),
          );
          for (const t of tags) promos.set(t.id, t);
          return {
            id: v.id,
            name: v.name,
            availableQty: v.quantity,
            price: Math.max(v.regular_price || 0, v.price),
            promoPrice: v.price,
            unitSize: { unitAbbr: "G", value: grams },
            labTests: { thc: lab(p.potency_thc), cbd: lab(p.potency_cbd) },
            promos: tags.map((t) => ({
              id: t.id,
              explicit: v.special_ids?.includes(t.id) === true,
            })),
          };
        })
        .filter((v) => v.promoPrice > 0);
      items.set(p.id, {
        id: p.id,
        name: p.name,
        brand: p.brand,
        category: { name: p.category },
        subcategory: { name: p.subcategory },
        strain: { prevalence: { name: p.strain_type } },
        images: [p.images?.[0]?.url],
        variants,
      });
    }
  }
  if (received !== total) throw Error("Incomplete catalog");
  return normalizeMenu(store, items, promos);
}
async function sweedMenu(store, signal, provider, code) {
  const products = new Map(),
    promos = new Map();
  let pages = 1;
  let received = 0;
  for (let page = 1; page <= pages; page++) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal.throwIfAborted();
    signal.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(cancel, 12000);
    try {
      const res = await fetch(
        "https://" + sweedHosts[provider] + "/Products/GetProductList",
        {
          method: "POST",
          cache: "no-store",
          credentials: "omit",
          referrerPolicy: "no-referrer",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            storeid: String(code),
          },
          body: JSON.stringify({
            filters: {},
            page,
            pageSize: 100,
            sortingMethodId: 7,
            searchTerm: "",
            platformOs: "web",
            productExposureContextId: 1,
            sourcePage: 1,
          }),
        },
      );
      if (!res.ok) throw Error("Menu HTTP " + res.status);
      const data = await res.json();
      if (
        !Array.isArray(data.list) ||
        data.page !== page ||
        !Number.isInteger(data.total) ||
        !(data.pageSize > 0) ||
        !Array.isArray(data.promos)
      )
        throw Error("Invalid menu");
      pages = Math.ceil(data.total / data.pageSize);
      received += data.list.length;
      if (page >= pages && received !== data.total)
        throw Error("Incomplete menu");
      if (pages > 25 || (!data.list.length && data.total))
        throw Error("Incomplete menu");
      for (const promo of data.promos)
        if (
          promo.isActiveBySchedule === true &&
          !promo.isConditional &&
          promo.name &&
          (!promo.endDate || Date.parse(promo.endDate) > Date.now()) &&
          (!promo.startDate || Date.parse(promo.startDate) <= Date.now())
        )
          promos.set(promo.id, promo);
      for (const item of data.list) products.set(item.id, item);
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
    }
  }
  return normalizeMenu(store, products, promos);
}
function normalizeMenu(store, items, promos) {
  const at = new Date().toISOString(),
    products = [],
    deals = [],
    eligible = new Map();
  const lab = (test) =>
    test?.unitAbbr === "%" && Number.isFinite(test.value?.[0])
      ? test.value[0]
      : null;
  for (const item of items.values()) {
    const category = menuCategories[item.category?.name];
    if (!category || !item.name) continue;
    for (const v of item.variants || []) {
      if (
        !(v.availableQty > 0 && v.price > 0) ||
        !Number.isFinite(v.price) ||
        !v.id ||
        (v.orderingAvailability?.reason &&
          v.orderingAvailability.reason !== "Available")
      )
        continue;
      const id =
        (goldStores[store.id] ? "gf-" : "live-") + store.id + "-" + v.id;
      const price =
        v.promoPrice > 0 && v.promoPrice < v.price ? v.promoPrice : v.price;
      const pct = Math.round(100 * (1 - price / v.price));
      const grams = v.unitSize?.unitAbbr === "G" ? v.unitSize.value : null;
      const promoIds = (v.promos || [])
        .filter((p) => p.isActiveBySchedule !== false && promos.has(p.id))
        .map((p) => p.id);
      for (const promoId of promoIds) {
        if (v.promos.some((p) => p.id === promoId && p.explicit === false))
          continue;
        if (!eligible.has(promoId)) eligible.set(promoId, []);
        eligible.get(promoId).push(id);
      }
      const labels = promoIds.map((k) => promos.get(k).name);
      products.push(
        Tp({
          id,
          dispensary_id: store.id,
          name: item.name,
          category,
          brand: item.brand?.name || store.name,
          shelf: item.productType?.name || item.category.name,
          subcategory: item.subcategory?.name,
          strain_type: item.strain?.prevalence?.name,
          package_size: v.name,
          package_size_grams: grams,
          pack_units: v.unitsInPackage,
          thc_percent: lab(v.labTests?.thc),
          cbd_percent: lab(v.labTests?.cbd),
          image_url: v.images?.[0] || item.images?.[0],
          inventory_status: "in_stock",
        }),
      );
      deals.push(
        Mp({
          id: "d-" + id,
          product_id: id,
          dispensary_id: store.id,
          current_price: price,
          regular_price: v.price,
          unit_price: grams > 0 ? price / grams : null,
          on_sale: price < v.price,
          discount_pct: pct,
          deal_type: pct ? "Percent off" : labels.length ? "Multi-buy" : null,
          deal_text: labels.join(" · ") || (pct ? "-" + pct + "%" : ""),
          first_seen_at: at,
          refreshed_at: at,
          last_seen_at: at,
          source_url: store.menu_url,
          raw_source_values: {
            has_price: true,
            discount_pct: pct,
            live: true,
            promotions: labels,
          },
        }),
      );
    }
  }
  const offers = [];
  for (const [key, ids] of eligible) {
    const promo = promos.get(key);
    const match =
      promo.name.match(/(?:^|:\s*)(\d+)[ -]+for[ -]+\$(\d+(?:\.\d+)?)$/i) ||
      promo.name.match(/^(\d+)\s+(?:[^$]*?\s+)?for\s*\$(\d+(?:\.\d+)?)/i);
    if (!match || Number(match[1]) < 2 || !Number(match[2])) continue;
    const n = Number(match[1]),
      total = Number(match[2]);
    offers.push({
      id:
        (goldStores[store.id] ? "gf-bundle-" : "live-bundle-") +
        store.id +
        "-" +
        key,
      n,
      total,
      detail:
        promo.name
          .replace(/:\s*\d+[ -]+for[ -]+\$[\d.]+$/i, "")
          .replace(/^\d+\s+for\s*\$[\d.]+\s*/i, "") || promo.name,
      ids,
      terms: promo.description,
      url: store.menu_url,
      verified: true,
    });
  }
  return { products, deals, offers, at };
}
function useMenus(base, cart, plans) {
  const [state, set] = B.useState({ menus: {}, pending: false, failed: 0 });
  const [cycle, bump] = B.useReducer((x) => x + 1, 0);
  const flyers = useFlyers(cycle);
  const ids = B.useMemo(() => {
    const list = (base.snapshot?.dispensaries || []).filter(
      (d) =>
        menuSource(d.id) &&
        (d.distance <= base.radius ||
          cart.some((x) =>
            x.productId.startsWith(
              (goldStores[d.id] ? "gf-" : "live-") + d.id + "-",
            ),
          ) ||
          plans.some((x) => x.storeId === d.id)),
    );
    return list
      .sort((a, b) => a.distance - b.distance)
      .map((x) => x.id)
      .join("|");
  }, [base.snapshot, base.radius, cart, plans]);
  B.useEffect(() => {
    let hidden = document.hidden;
    const visible = () => {
      if (document.hidden) hidden = true;
      else if (hidden) {
        hidden = false;
        bump();
      }
    };
    const resume = (e) => {
      if (e.persisted) {
        hidden = false;
        bump();
      }
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pageshow", resume);
    window.addEventListener("online", bump);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("online", bump);
    };
  }, []);
  B.useEffect(() => {
    if (!ids) {
      set({ menus: {}, pending: false, failed: 0 });
      return;
    }
    const controller = new AbortController();

    const queue = ids.split("|"),
      menus = {},
      limited = new Set(),
      active = new Map();
    const stores = new Map(base.snapshot.dispensaries.map((d) => [d.id, d]));
    let failed = 0,
      timer;
    const publish = (pending) => {
      timer = null;
      if (!controller.signal.aborted)
        set({ menus: { ...menus }, pending, failed, checked: Date.now() });
    };
    publish(true);
    async function worker() {
      while (queue.length && !controller.signal.aborted) {
        const index = queue.findIndex(
          (id) => (active.get(menuSource(id)[0]) || 0) < 2,
        );
        if (index < 0) return;
        const [id] = queue.splice(index, 1),
          provider = menuSource(id)[0];
        if (limited.has(provider)) {
          failed++;
          continue;
        }
        active.set(provider, (active.get(provider) || 0) + 1);
        try {
          menus[id] = await loadMenu(stores.get(id), controller.signal);
        } catch (error) {
          failed++;
          if (error.message === "Menu HTTP 429") limited.add(provider);
        } finally {
          active.set(provider, active.get(provider) - 1);
        }
        if (!timer && !controller.signal.aborted)
          timer = setTimeout(() => publish(true), 750);
      }
    }
    Promise.all(Array.from({ length: 4 }, worker)).then(() => {
      clearTimeout(timer);
      publish(false);
    });
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [ids, cycle]);
  const snapshot = B.useMemo(() => {
    if (!base.snapshot) return null;
    const batches = Object.values(state.menus);
    if (!batches.length) return base.snapshot;
    return {
      ...base.snapshot,
      dispensaries: base.snapshot.dispensaries.map((d) => {
        const batch = state.menus[d.id];
        return batch
          ? {
              ...d,
              currentMenu: true,
              menu_url: menuSource(d.id)[2] || d.menu_url,
              last_refreshed: batch.at,
              deal_count: batch.products.length,
              bundles: batch.offers,
            }
          : d;
      }),
      products: [
        ...batches.flatMap((b) => b.products),
        ...base.snapshot.products.filter((p) => !state.menus[p.dispensary_id]),
      ],
      deals: [
        ...batches.flatMap((b) => b.deals),
        ...base.snapshot.deals.filter((d) => !state.menus[d.dispensary_id]),
      ],
    };
  }, [base.snapshot, state.menus]);
  return {
    ...base,
    snapshot,
    flyers,
    refresh: bump,
    feed: state,
    available: !!ids,
  };
}
function FeedStatus({ catalog, only, toggle }) {
  const { pending, failed, menus, checked } = catalog.feed;
  const count = Object.keys(menus).filter((id) =>
    catalog.snapshot?.dispensaries.some(
      (d) => d.id === id && d.distance <= catalog.radius,
    ),
  ).length;
  return (
    <div className={"feedBar" + (pending || !count ? " inactiveFeed" : "")}>
      <span role="status">
        {pending
          ? "Checking menus… " + count + " updated"
          : count
            ? "" +
              count +
              " menu" +
              (count === 1 ? "" : "s") +
              " checked at " +
              formatClock(checked)
            : failed
              ? "Menu refresh unavailable"
              : catalog.loading
                ? "Loading menus…"
                : "No connected menus in range"}
        {failed && count ? " · " + failed + " unavailable" : ""}
      </span>
      <span>Archived prices · {archiveDate}</span>
      {toggle && !!(count || only) && (
        <button aria-pressed={only} onClick={() => toggle(!only)}>
          {only ? "Show archive too" : "Fresh only"}
        </button>
      )}
      <button onClick={catalog.refresh} disabled={pending}>
        Refresh ↻
      </button>
    </div>
  );
}
const flyerSource =
  "https://flcannabisdeals.org/todays-florida-dispensary-deals/";
function useFlyers(cycle) {
  const [data, setData] = B.useState(null);
  B.useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    let current = true;
    async function load() {
      try {
        const response = await fetch(
          "https://flcannabisdeals.org/wp-json/wp/v2/pages?slug=todays-florida-dispensary-deals",
          {
            cache: "no-store",
            referrerPolicy: "no-referrer",
            credentials: "omit",
            signal: ctrl.signal,
          },
        );
        if (!response.ok) throw Error("No flyers");
        const [page] = await response.json();
        const modified = Date.parse(page.modified_gmt + "Z");
        const urls = Array.from(
          new Set(
            Array.from(
              page.content.rendered.matchAll(
                /data-full="(https:\/\/flcannabisdeals\.org\/wp-content\/uploads\/[\w./-]+\.(?:webp|png|jpe?g))"/gi,
              ),
              (m) => m[1],
            ),
          ),
        ).slice(0, 60);
        if (current) setData({ urls, modified });
      } catch {
        if (current) setData({ urls: [] });
      } finally {
        clearTimeout(timer);
      }
    }
    load();
    return () => {
      current = false;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [cycle]);
  return data;
}
function Flyers({ data }) {
  return (
    <section className="flyers">
      <h2>Florida deal flyers</h2>
      <p>
        Statewide offers from{" "}
        <a href={flyerSource} target="_blank" rel="noreferrer">
          FL Cannabis Deals ↗
        </a>
        {data?.modified
          ? " · Source updated " + new Date(data.modified).toLocaleDateString()
          : ""}
        . Check dates and participating stores on each flyer.
      </p>
      {!data ? (
        <p>Checking for flyers…</p>
      ) : !data.urls.length ? (
        <p>Flyers unavailable. Visit the source above for updates.</p>
      ) : (
        <div className="leafGrid">
          {data.urls.map((url, i) => (
            <a key={url} href={url} target="_blank" rel="noreferrer">
              <img
                loading="lazy"
                referrerPolicy="no-referrer"
                src={url}
                alt={"Open promotion " + (i + 1) + " from FL Cannabis Deals"}
              />
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
