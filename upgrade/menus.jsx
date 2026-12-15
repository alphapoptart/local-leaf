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
    ? d.rechecking
      ? "Rechecking · Last checked " + formatClock(d.last_refreshed)
      : (d.catalogCount
          ? d.catalogCount + " products · Full menu checked "
          : d.partial
            ? "PotBot · Partial menu checked "
            : "Checked ") + formatClock(d.last_refreshed)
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

// Older mobile browsers support AbortController but lack AbortSignal.any.
function menuDeadline(ms, parent) {
  if (
    typeof AbortSignal.timeout === "function" &&
    (!parent || typeof AbortSignal.any === "function")
  ) {
    const timer = AbortSignal.timeout(ms);
    return parent ? AbortSignal.any([parent, timer]) : timer;
  }
  if (parent?.aborted) return parent;
  const controller = new AbortController();
  const timer = setTimeout(cancel, ms);
  function cancel() {
    clearTimeout(timer);
    parent?.removeEventListener("abort", cancel);
    controller.abort();
  }
  parent?.addEventListener("abort", cancel, { once: true });
  return controller.signal;
}
const localMenus = new Set(
  typeof document !== "undefined" && location.hostname === "127.0.0.1"
    ? (document.querySelector('meta[name="leaf-direct"]')?.content || "").split(
        ",",
      )
    : [],
);
const operatorMenus = new Set(
  typeof document !== "undefined" && location.hostname === "127.0.0.1"
    ? (document.querySelector('meta[name="leaf-operator"]')?.content || "")
        .split(",")
        .filter(Boolean)
    : [],
);
async function fullStoreMenu(store, signal) {
  const operator = operatorMenus.has(store.id);
  const response = await fetch(
    "/local-leaf/full-menu/" + encodeURIComponent(store.id),
    {
      cache: "no-store",
      credentials: "omit",
      headers: { "X-Local-Leaf": "catalog" },
      signal: menuDeadline(55000, signal),
    },
  );
  if (!response.ok) throw Error("Menu HTTP " + response.status);
  const data = await response.json();
  const { rows, total, url, at } = data;
  if (
    data.id !== store.id ||
    !Number.isInteger(total) ||
    total <= 0 ||
    !Array.isArray(rows) ||
    rows.length < total ||
    !Number.isFinite(Date.parse(at)) ||
    Math.abs(Date.now() - Date.parse(at)) > 120000 ||
    !(operator
      ? /^https:\/\/(www\.)?(trulieve|curaleaf|risecannabis|ayrdispensaries)\.com\//.test(
          url,
        )
      : new URL(url).origin === "https://growhealthy.com")
  )
    throw Error("Invalid store response");
  const products = [],
    deals = [];
  for (const x of rows) {
    const id = "live-" + store.id + (operator ? "-op-" : "-gh-") + x.key;
    const promotions = (x.promotions || []).filter((t) =>
      insideHours(t, store),
    );
    const pct = Math.round(100 * (1 - x.price / x.regular));
    products.push(
      Tp({
        id,
        dispensary_id: store.id,
        name: x.name,
        brand: x.brand,
        category: x.category,
        shelf: x.category,
        package_size: x.size,
        package_size_grams: x.grams,
        thc_percent: x.thc,
        cbd_percent: x.cbd,
        strain_type: x.strain,
        image_url: x.image,
        inventory_status: "unknown",
      }),
    );
    deals.push(
      Mp({
        id: "d-" + id,
        product_id: id,
        dispensary_id: store.id,
        current_price: x.price,
        regular_price: x.regular,
        unit_price: x.grams > 0 ? x.price / x.grams : null,
        on_sale: x.price < x.regular,
        discount_pct: pct,
        deal_type: pct ? "Percent off" : null,
        deal_text: promotions.join(" · ") || (pct ? "-" + pct + "%" : ""),
        source_url: url,
        first_seen_at: at,
        refreshed_at: at,
        last_seen_at: at,
        raw_source_values: {
          live: true,
          has_price: true,
          discount_pct: pct,
          promotions,
        },
      }),
    );
  }
  return { products, deals, at, offers: [], catalogCount: total, source: url };
}

function menuSource(id) {
  if (operatorMenus.has(id)) return ["operator", id];
  if (localMenus.has(id)) return ["grow", id];
  if (menuSources[id]) return menuSources[id];
  if (goldStores[id]) return ["gold", goldStores[id]];
  const info = listingStores[id];
  return info && ["potbot", info[0], "https://potbot.co/dispensary/" + info[0]];
}
const sweedHosts = {
  muv: "web-ui-production.sweedpos.com/_api/proxy",
  fluent: "shop.getfluent.com/_api",
  gold: "web-ui-prime.sweedpos.com/_api/proxy",
};
// Respect a supplier's Retry-After across refreshes and store changes.
// A partial fallback has its own limit, independent of the direct reader.
const retryTimes = new Map();
async function supplierFetch(provider, url, options) {
  if ((retryTimes.get(provider) || 0) > Date.now())
    throw Error("Menu HTTP 429");
  const response = await fetch(url, options);
  if (response.status === 429) {
    const value = response.headers.get("Retry-After");
    const time =
      value && /^\d+$/.test(value)
        ? Date.now() + Number(value) * 1000
        : Date.parse(value);
    retryTimes.set(
      provider,
      Math.max(
        retryTimes.get(provider) || 0,
        Number.isFinite(time) && time > Date.now() ? time : Date.now() + 60000,
      ),
    );
  }
  return response;
}
async function loadMenu(store, signal) {
  const [provider, code, url] = menuSource(store.id);
  if (provider === "grow" || provider === "operator") {
    try {
      return await fullStoreMenu(store, signal);
    } catch (error) {
      if (signal.aborted || !listingStores[store.id]) throw error;
      return publicListings(
        store,
        signal,
        "https://potbot.co/dispensary/" + listingStores[store.id][0],
      );
    }
  }
  if (provider === "potbot") return publicListings(store, signal, url);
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
    const res = await supplierFetch(provider, url, {
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: menuDeadline(15000, signal),
    });
    if (!res.ok) throw Error("Menu HTTP " + res.status);
    const data = await res.json();
    if (
      !Array.isArray(data.results) ||
      data.page !== page ||
      !Number.isInteger(data.total) ||
      !Number.isInteger(data.pages) ||
      data.pages > 25 ||
      data.total < 0 ||
      data.pages < 0 ||
      (data.total > 0 && !data.results.length) ||
      (page > 1 && (data.pages !== pages || data.total !== total))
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
              insideHours(t.name, store) &&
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
// Some catalogs publish a scheduled promotion as active the night before.
// Respect explicit hours in the name as well as the provider's date flags.
function insideHours(title, store, now = new Date()) {
  const m = String(title).match(
    /\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?m\.?\s*(?:-|–|—|to|until)\s*(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?m\b/i,
  );
  if (!m) return true;
  const minutes = (h, min, ap) =>
    ((Number(h) % 12) + (ap.toLowerCase() === "p" ? 12 : 0)) * 60 +
    Number(min || 0);
  const start = minutes(m[1], m[2], m[3]),
    end = minutes(m[4], m[5], m[6]);
  const zone = store.longitude < -85 ? "America/Chicago" : "America/New_York";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(now);
  const current =
    Number(parts.find((x) => x.type === "hour").value) * 60 +
    Number(parts.find((x) => x.type === "minute").value);
  return end > start
    ? current >= start && current < end
    : current >= start || current < end;
}
async function sweedMenu(store, signal, provider, code) {
  const products = new Map(),
    promos = new Map();
  let pages = 1;
  let received = 0,
    total,
    pageSize;
  for (let page = 1; page <= pages; page++) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal.aborted) throw Error("Menu cancelled");
    signal.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(cancel, 12000);
    try {
      const res = await supplierFetch(
        provider,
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
        data.total < 0 ||
        !Number.isInteger(data.pageSize) ||
        data.pageSize <= 0 ||
        (page > 1 && (total !== data.total || pageSize !== data.pageSize)) ||
        !Array.isArray(data.promos)
      )
        throw Error("Invalid menu");
      total = data.total;
      pageSize = data.pageSize;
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
          insideHours(promo.name, store) &&
          (!promo.endDate || Date.parse(promo.endDate) > Date.now()) &&
          (!promo.startDate || Date.parse(promo.startDate) <= Date.now())
        )
          promos.set(promo.id, promo);
      for (const item of data.list) {
        // Sweed can publish separate package rows under one product ID.
        const packageKey = JSON.stringify([
          item.id,
          (item.variants || []).map((v) => v.id),
        ]);
        const prior = products.get(packageKey);
        if (
          item.id == null ||
          (prior &&
            (prior.name !== item.name ||
              JSON.stringify(prior.variants) !== JSON.stringify(item.variants)))
        )
          throw Error("Incomplete menu: duplicate product");
        products.set(packageKey, item);
      }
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
    eligible = new Map(),
    seenVariants = new Set();
  const lab = (test) =>
    test?.unitAbbr === "%" &&
    test.value?.length === 1 &&
    Number.isFinite(test.value[0]) &&
    test.value[0] >= 0 &&
    test.value[0] <= 100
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
      if (seenVariants.has(id)) throw Error("Ambiguous option ID");
      seenVariants.add(id);
      const price =
        Number.isFinite(v.promoPrice) &&
        v.promoPrice > 0 &&
        v.promoPrice < v.price
          ? v.promoPrice
          : v.price;
      const pct = Math.round(100 * (1 - price / v.price));
      const grams =
        v.unitSize?.unitAbbr === "G" &&
        Number.isFinite(v.unitSize.value) &&
        v.unitSize.value > 0
          ? v.unitSize.value
          : null;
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
          pack_units: v.unitsInPackage > 1 ? v.unitsInPackage : null,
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

  const [limit, expand] = B.useState(100);
  B.useEffect(() => expand(100), [base.radius, base.locationName]);
  const [requests, request] = B.useState([]);
  const cache = B.useRef({ cycle: -1, menus: {} });
  const [retry, retryStore] = B.useState(null);
  const { ids, remaining } = B.useMemo(() => {
    const local = [],
      extra = [];
    for (const d of base.snapshot?.dispensaries || []) {
      if (!menuSource(d.id)) continue;
      if (d.distance <= base.radius) local.push(d);
      if (
        plans.some((x) => x.storeId === d.id) ||
        cart.some(
          (x) =>
            x.storeId === d.id ||
            x.productId.startsWith(
              (goldStores[d.id] ? "gf-" : "live-") + d.id + "-",
            ),
        ) ||
        (requests.includes(d.id) && d.distance <= base.radius)
      )
        extra.push(d.id);
    }
    local.sort((a, b) => a.distance - b.distance);
    const selected = new Set([
      ...local.slice(0, limit).map((d) => d.id),
      ...extra,
    ]);
    return {
      ids: Array.from(selected).join("|"),
      remaining: local.filter((d) => !selected.has(d.id)).length,
    };
  }, [base.snapshot, base.radius, cart, plans, requests, limit]);
  B.useEffect(() => {
    let hidden = document.hidden;
    const interval = setInterval(
      () => {
        if (!document.hidden) bump();
      },
      15 * 60 * 1000,
    );
    const visible = () => {
      if (document.hidden) hidden = true;
      else if (hidden) {
        hidden = false;
        bump();
      }
    };
    const reconnect = () => bump();
    const resume = (e) => {
      if (e.persisted) {
        hidden = false;
        bump();
      }
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pageshow", resume);
    window.addEventListener("online", reconnect);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("online", reconnect);
    };
  }, []);
  B.useEffect(() => {
    if (!ids) {
      set({ menus: {}, pending: false, failed: 0 });
      return;
    }
    const controller = new AbortController();

    const stores = new Map(base.snapshot.dispensaries.map((d) => [d.id, d]));
    const menus = {},
      queue = [],
      done = new Set();
    const previous = cache.current.cycle === cycle ? cache.current.menus : {};
    // While prices are being rechecked, avoid swapping product details for
    // archive rows. Never retain the previous price when a new read fails.
    const rechecking = new Map();
    const target =
      retry &&
      retry !== cache.current.retry &&
      retry.ids === ids &&
      retry.cycle === cycle
        ? retry.id
        : null;
    let failed = 0;
    for (const id of ids.split("|")) {
      const prior = previous[id];
      if (target && target !== id) {
        if (prior) menus[id] = prior;
        else failed++;
        done.add(id);
        continue;
      }
      if (
        prior &&
        Date.now() - Date.parse(prior.at) <
          (prior.catalogCount ? 120000 : 180000)
      ) {
        menus[id] = prior;
        done.add(id);
      } else {
        const last = cache.current.menus[id];
        if (
          last &&
          Date.now() - Date.parse(last.at) <
            (last.catalogCount ? 120000 : 15 * 60000)
        )
          rechecking.set(id, last);
        queue.push(id);
      }
    }
    cache.current = { cycle, menus, retry };
    const priority = new Set([
      ...requests,
      ...plans.map((p) => p.storeId),
      ...cart.map((p) => p.storeId),
    ]);
    queue.sort((a, b) => Number(priority.has(b)) - Number(priority.has(a)));
    const active = new Map();

    let timer;
    const publish = (pending) => {
      timer = null;
      if (!controller.signal.aborted)
        set({
          ids,
          cycle,
          menus: { ...Object.fromEntries(rechecking), ...menus },
          rechecking: new Set(rechecking.keys()),
          done: new Set(done),
          pending,
          failed,
          checked: target ? state.checked : Date.now(),
        });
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

        active.set(provider, (active.get(provider) || 0) + 1);
        try {
          const batch = await loadMenu(stores.get(id), controller.signal);
          if (!controller.signal.aborted) menus[id] = batch;
        } catch {
          failed++;
        } finally {
          rechecking.delete(id);
          done.add(id);
          active.set(provider, active.get(provider) - 1);
        }
        if (!timer && !controller.signal.aborted)
          timer = setTimeout(
            () => publish(true),
            Object.keys(menus).length < 10 ? 450 : 1400,
          );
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
  }, [ids, cycle, retry]);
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
              rechecking: state.rechecking?.has(d.id),
              partial: batch.partial,
              catalogCount: batch.catalogCount,
              announcements: batch.announcements,
              menu_url:
                batch.partial &&
                d.menu_url?.startsWith("https://www.trulieve.com/")
                  ? d.menu_url
                  : batch.source || menuSource(d.id)[2] || d.menu_url,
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
    refresh: () => {
      if (
        base.snapshot?.archiveUnavailable ||
        base.snapshot?.directoryUnavailable ||
        base.error
      ) {
        catalogRequest = null;
        directoryRequest = readDirectory();
        base.refresh();
      }
      bump();
    },
    feed:
      ids && (state.ids !== ids || state.cycle !== cycle)
        ? { ...state, pending: true, done: new Set() }
        : state,
    available: !!ids,
    remaining,
    loadMore: () => expand((n) => n + 50),
    requestStore: (id) => {
      if (
        !state.pending &&
        state.cycle === cycle &&
        state.ids === ids &&
        state.done?.has(id)
      ) {
        retryStore({ id, ids, cycle });
      } else request((prev) => (prev.includes(id) ? prev : [id, ...prev]));
    },
    selected: new Set(ids.split("|")),
  };
}
function FeedStatus({ catalog, only, toggle }) {
  const { pending, failed, menus, checked } = catalog.feed;
  const checkedStores =
    catalog.snapshot?.dispensaries.filter(
      (d) => d.distance <= catalog.radius && menus[d.id] && !d.rechecking,
    ) || [];
  const count = checkedStores.length,
    partial = checkedStores.filter((d) => d.partial).length;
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
        {partial > 0 ? " · " + partial + " partial" : ""}
        {failed && count ? " · " + failed + " unavailable" : ""}
      </span>
      <span>
        {catalog.snapshot?.archiveUnavailable
          ? "Archive unavailable"
          : catalog.snapshot?.directoryUnavailable
            ? "Directory incomplete"
            : "Archive · " + archiveDate}
      </span>
      {catalog.remaining > 0 && (
        <button onClick={catalog.loadMore} disabled={pending}>
          Check {Math.min(50, catalog.remaining)} more ({catalog.remaining}{" "}
          left)
        </button>
      )}
      {toggle && !!(count || only) && (
        <button aria-pressed={only} onClick={() => toggle(!only)}>
          {only ? "Show archive too" : "Hide archive"}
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
    setData(null);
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
function FlyerPhoto({ url, index }) {
  const [failed, setFailed] = B.useState(false);
  return failed ? (
    <span>Flyer {index + 1} could not load. Open original ↗</span>
  ) : (
    <img
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      src={url}
      alt={"Open promotion " + (index + 1) + " from FL Cannabis Deals"}
      onError={() => setFailed(true)}
    />
  );
}
function Flyers({ data, catalog }) {
  return (
    <section className="flyers">
      <ChainOffers catalog={catalog} />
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
              <FlyerPhoto index={i} url={url} />
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

function ChainOffers({ catalog }) {
  const [query, search] = B.useState("");
  const [limit, expand] = B.useState(6);
  const rows = B.useMemo(() => {
    const result = new Map();
    for (const d of catalog.snapshot?.dispensaries || []) {
      if (d.distance > catalog.radius) continue;
      for (const sale of d.announcements || []) {
        const key = sale.chain + "|" + sale.name;
        if (!result.has(key)) result.set(key, { ...sale, key });
      }
    }
    return Array.from(result.values());
  }, [catalog.snapshot, catalog.radius]);
  const shown = rows.filter((x) => matches(x.chain + " " + x.name, query));
  return (
    <section className="reportedOffers">
      <h2>Chain offers</h2>
      <p>
        Offers reported by{" "}
        <a href="https://potbot.co/deals" target="_blank" rel="noreferrer">
          PotBot ↗
        </a>{" "}
        for chains nearby. Check dates and participating locations. These offers
        are excluded from cart totals.
      </p>
      <div className="leafTools">
        <input
          type="search"
          aria-label="Search chain offers"
          placeholder="Search stores or offers"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            expand(6);
          }}
        />
      </div>
      <p role="status">
        {shown.length
          ? shown.length + " offers"
          : catalog.feed.pending
            ? "Checking offers…"
            : query
              ? "No matching offers"
              : "No dated offers found nearby"}
      </p>
      <div className="leafGrid">
        {shown.slice(0, limit).map((s) => (
          <article className="bundleCard" key={s.key}>
            <div className="leafRow">
              <strong>{s.chain}</strong>
              <small>{s.end}</small>
            </div>
            <h3>{s.name}</h3>
            <a href={s.url} target="_blank" rel="noreferrer">
              See source ↗
            </a>
          </article>
        ))}
      </div>
      {shown.length > limit && (
        <button className="leafCTA" onClick={() => expand(limit + 12)}>
          Show more offers
        </button>
      )}
    </section>
  );
}
