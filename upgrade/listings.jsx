// PotBot publishes partial price lists on public, store-specific HTML pages.
// Only read inert markup. Never insert the response into the live document.
function listedGrams(name) {
  if (/\d\s*[x×]\s*\.?\d|\bpack\b|\d\s*\/\s*\d|\d+\s*pk\b/i.test(name))
    return null;
  const weights = Array.from(
    name.matchAll(/(?:^|[^\w.,/])(\d+(?:\.\d+)?|\.\d+)\s*(?:g|grams?)\b/gi),
  );
  return weights.length === 1 && Number(weights[0][1]) > 0
    ? Number(weights[0][1])
    : null;
}
function listingAddress(value) {
  return String(value || "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}
function listingPage(store, html, url) {
  if (html.length > 2500000 || !/<\/html>\s*$/i.test(html))
    throw Error("Incomplete price page");
  const template = document.createElement("template");
  template.innerHTML = html;
  const page = template.content;
  let location;
  for (const script of page.querySelectorAll(
    'script[type="application/ld+json"]',
  )) {
    const entry = JSON.parse(script.textContent);
    if (entry["@type"] === "MedicalBusiness" && entry.url === url)
      location = entry;
  }
  const expected = listingStores[store.id];
  if (
    !location ||
    location.address?.addressRegion !== "FL" ||
    !expected ||
    listingAddress(location.address.streetAddress) !== expected[1]
  )
    throw Error("Unmatched store address");
  const at = new Date().toISOString();
  const text = (node, selector) =>
    node.querySelector(selector)?.textContent.trim() || "";
  const price = (s) =>
    /^\$\d{1,4}(\.\d{1,2})?$/.test(s) ? Number(s.slice(1)) : null;
  const entries = new Map(),
    excluded = new Set(),
    announcements = [];
  const types = {
    flower: "Flower",
    vapes: "Vapes",
    concentrates: "Concentrates",
    edibles: "Edibles",
    prerolls: "Pre-Rolls",
    tinctures: "Tinctures",
    topicals: "Topicals",
  };
  let chain = "";
  for (const section of page.querySelectorAll(".page-section")) {
    const label =
      section.querySelector("h2")?.firstChild?.textContent.trim() || "";
    const category = types[label.toLowerCase()];
    if (/ deals$/i.test(label)) {
      chain = label.slice(0, -6);
      for (const item of section.querySelectorAll(".item-deal")) {
        const name = text(item, ".item-name"),
          end = text(item, ".item-end");
        if (
          name &&
          insideHours(name, store) &&
          /^ends (today|tomorrow|in [1-9]\d*d)$/i.test(end) &&
          !/\b(?:ended|expired)\b/i.test(name)
        )
          announcements.push({ name, end, chain, url });
      }
    }
    if (!category) continue;
    for (const node of section.querySelectorAll("a.item")) {
      const name = text(node, ".item-name"),
        current = price(text(node, ".item-price")),
        original = price(text(node, ".item-orig"));
      if (!name || !(current > 0)) continue;
      const regular = original > current ? original : current;
      const grams = listedGrams(name);
      const potency = Number(
        text(node, ".item-thc").match(/^THC\s*([\d.]+)%$/i)?.[1],
      );
      const thc =
        potency > 0 &&
        potency <= 100 &&
        ["Flower", "Vapes", "Concentrates", "Pre-Rolls"].includes(category)
          ? potency
          : null;
      // No variant IDs on this source. Conflicting prices for indistinguishable
      // options are unsafe to use in a cart, even if one looks like a bargain.
      const id =
        "live-" +
        store.id +
        "-pb-" +
        category +
        "-" +
        encodeURIComponent(name.toLowerCase());
      const prev = entries.get(id);
      if (prev && (prev.current !== current || prev.regular !== regular))
        excluded.add(id);
      entries.set(id, {
        name,
        category,
        current,
        regular,
        grams,
        thc: prev && prev.thc !== thc ? null : thc,
      });
    }
  }
  const products = [],
    deals = [];
  for (const [id, p] of entries) {
    if (excluded.has(id)) continue;
    const pct = Math.round(100 * (1 - p.current / p.regular));
    products.push(
      Tp({
        id,
        dispensary_id: store.id,
        name: p.name,
        category: p.category,
        shelf: p.category,
        brand: location.name?.split(" ")[0] || store.name,
        package_size_grams: p.grams,
        package_size: p.grams ? p.grams + " g" : null,
        thc_percent: p.thc,
        inventory_status: "unknown",
      }),
    );
    deals.push(
      Mp({
        id: "d-" + id,
        product_id: id,
        dispensary_id: store.id,
        current_price: p.current,
        regular_price: p.regular,
        unit_price: p.grams > 0 ? p.current / p.grams : null,
        on_sale: p.current < p.regular,
        discount_pct: pct,
        deal_type: pct ? "Percent off" : null,
        deal_text: pct ? "-" + pct + "%" : "",
        first_seen_at: at,
        last_seen_at: at,
        refreshed_at: at,
        source_url: url,
        raw_source_values: {
          has_price: true,
          discount_pct: pct,
          live: true,
          partial: true,
        },
      }),
    );
  }
  if (!products.length) throw Error("No priced listings");
  return { at, products, deals, offers: [], announcements, partial: true };
}
async function publicListings(store, signal, url) {
  const res = await fetch(url, {
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!res.ok) throw Error("Menu HTTP " + res.status);
  return listingPage(store, await res.text(), url);
}
