// Local browser pilot. Observe only the medical All Products pages loaded by
// the public storefront. Do not replay its private requests or handle login.
const stores = require("./grow-stores.json");
function validatePages(store, pages) {
  const result = [],
    ids = new Set();
  const categories = {
    Flower: "Flower",
    Vaporizers: "Vapes",
    Concentrate: "Concentrates",
    Edible: "Edibles",
    "Pre-Rolls": "Pre-Rolls",
    Topicals: "Topicals",
    Accessories: "Accessories",
    Tincture: "Tinctures",
    Orals: "Oral",
  };
  const pct = (x) =>
    x?.unit === "PERCENTAGE" &&
    x.range?.length === 1 &&
    Number.isFinite(x.range[0]) &&
    x.range[0] >= 0 &&
    x.range[0] <= 100
      ? x.range[0]
      : null;
  const total = pages[0]?.total;
  if (
    !Number.isSafeInteger(total) ||
    total <= 0 ||
    pages.length !== pages[0].count
  )
    throw Error("Missing catalog pages");
  for (const [number, batch] of pages.entries()) {
    if (
      batch.number !== number ||
      batch.total !== total ||
      batch.count !== pages.length ||
      batch.type !== "med" ||
      batch.store !== store ||
      !batch.products.length
    )
      throw Error("Inconsistent catalog");
    for (const p of batch.products) {
      if (
        p.DispensaryID !== store ||
        !p._id ||
        ids.has(p._id) ||
        !p.Name ||
        !Array.isArray(p.Options) ||
        !p.Options.length ||
        p.Options.length !== p.medicalPrices?.length ||
        new Set(p.Options).size !== p.Options.length
      )
        throw Error("Ambiguous catalog item");
      ids.add(p._id);
      for (const [i, size] of p.Options.entries()) {
        const regular = p.medicalPrices[i],
          price = p.medicalSpecialPrices?.[i] ?? regular;
        if (
          !Number.isFinite(price) ||
          !Number.isFinite(regular) ||
          price <= 0 ||
          price > regular ||
          typeof size !== "string" ||
          !size
        )
          throw Error("Unverified medical price");
        const weight = p.rawOptions?.[i]?.match(/^(\d+(?:\.\d+)?)\s*g$/i);
        result.push({
          key: p._id + "-" + encodeURIComponent(size),
          name: p.Name,
          brand: p.brandName || "GrowHealthy",
          category: categories[p.type] || p.type || "Other",
          size: size === "N/A" ? null : size,
          grams: weight ? Number(weight[1]) : null,
          regular,
          price,
          thc: pct(p.THCContent),
          cbd: pct(p.CBDContent),
          strain: p.strainType,
          image:
            typeof p.Image === "string" && p.Image.startsWith("https://")
              ? p.Image
              : null,
          // Card terms are informational. An option-specific link must be
          // supplied separately before Local Leaf can calculate bundle totals.
          promotions:
            p.Options.length === 1
              ? (p.productCardSpecials || [])
                  .filter(
                    (x) =>
                      typeof x.name === "string" &&
                      ["med", "both", "medical"].includes(x.menuType) &&
                      (!x.startDate || Date.parse(x.startDate) <= Date.now()) &&
                      (!x.endDate || Date.parse(x.endDate) > Date.now()),
                  )
                  .map((x) => x.name)
              : [],
        });
      }
    }
  }
  if (
    ids.size !== total ||
    new Set(result.map((p) => p.key)).size !== result.length
  )
    throw Error("Missing or duplicate products");
  return result;
}
async function readStore(browser, id) {
  const entry = stores[id];
  if (!entry) throw Error("Unknown store");
  const page = await browser.newPage({ acceptDownloads: false });
  const timeout = setTimeout(() => page.close().catch(() => {}), 45000);
  page.setDefaultTimeout(16000);
  try {
    const waitForPage = (number) =>
      page.waitForResponse((r) => {
        const u = new URL(r.url());
        if (
          u.origin !== "https://growhealthy.com" ||
          u.searchParams.get("operationName") !== "FilteredProducts"
        )
          return false;
        const v = JSON.parse(u.searchParams.get("variables") || "{}"),
          f = v.productsFilter;
        return (
          v.page === number &&
          f?.pricingType === "med" &&
          f.dispensaryId === entry.store &&
          f.types?.length === 0 &&
          !f.subcategories?.length
        );
      });
    const [first, doc] = await Promise.all([
      waitForPage(0),
      page.goto(entry.url, { waitUntil: "domcontentloaded" }),
    ]);
    const html = await doc.text();
    if (
      !doc.ok() ||
      page.url().split("?")[0] !== entry.url ||
      !html.includes(JSON.stringify(entry.address)) ||
      !html.includes(JSON.stringify(entry.store))
    )
      throw Error("Store identity changed");
    let pages = [],
      res = first;
    for (let i = 0; i < 15; i++) {
      if (await page.locator("dialog[open],[role=dialog]:visible").count())
        throw Error("Manual confirmation needed");
      if (!res.ok()) throw Error("Storefront unavailable");
      const v = JSON.parse(new URL(res.url()).searchParams.get("variables")),
        data = await res.json();
      if (data.errors?.length) throw Error("Incomplete page");
      const { queryInfo, products } = data.data.filteredProducts;
      pages.push({
        number: v.page,
        type: v.productsFilter.pricingType,
        store: v.productsFilter.dispensaryId,
        total: queryInfo.totalCount,
        count: queryInfo.totalPages,
        products,
      });
      if (i + 1 >= queryInfo.totalPages) break;
      const next = page.getByRole("button", {
        name: "go to next page",
        exact: true,
      });
      await next.waitFor({ state: "visible" });
      [res] = await Promise.all([waitForPage(i + 1), next.click()]);
    }
    const rows = validatePages(entry.store, pages);
    return {
      id,
      url: entry.url,
      total: pages[0].total,
      pages: pages.length,
      rows,
      at: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timeout);
    await page.close().catch(() => {});
  }
}
module.exports = { readStore, validatePages };
