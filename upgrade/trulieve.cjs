// A product page without a selected location can only give a reference price.
const fs = require("node:fs"),
  path = require("node:path"),
  zlib = require("node:zlib");
const origin = "https://www.trulieve.com",
  file = path.join(__dirname, "../data/trulieve-links.bin");
function parseParts(xmls) {
  const result = new Set();
  for (const xml of xmls) {
    if (!/<\/urlset>\s*$/.test(xml)) throw Error("Incomplete product index");
    for (const [, slug] of xml.matchAll(
      /<loc>https:\/\/www\.trulieve\.com\/product\/([a-z0-9-]{1,220})<\/loc>/g,
    ))
      result.add(slug);
  }
  if (!result.size) throw Error("Missing products");
  return Array.from(result);
}
async function fetchCatalog() {
  const signal = AbortSignal.timeout(11000);
  const get = async (url) => {
    const r = await fetch(url, { redirect: "error", signal });
    if (!r.ok || !r.headers.get("content-type")?.includes("xml"))
      throw Error("Index unavailable");
    return r.text();
  };
  const root = await get(origin + "/pwa-sitemap.xml");
  const urls = [
    ...root.matchAll(
      /<loc>(https:\/\/www\.trulieve\.com\/media\/sitemap\/pwasitemap_\d+\.xml)<\/loc>/g,
    ),
  ].map((m) => m[1]);
  if (!urls.length || urls.length > 10 || !root.includes("</sitemapindex>"))
    throw Error("Unexpected index");
  const parts = [];
  for (const url of urls) parts.push(await get(url));
  return parseParts(parts);
}
async function update() {
  const slugs = await fetchCatalog();
  fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(slugs)));
  console.log(slugs.length, "product links");
}
function verifiedPrice(slug, fields) {
  const { url, canonical, title, amount, currency, text } = fields;
  if (
    url !== origin + "/product/" + slug ||
    canonical !== url ||
    !title?.trim() ||
    currency !== "USD" ||
    !/^\d{1,4}(?:\.\d{1,2})?$/.test(amount) ||
    Number(amount) <= 0 ||
    !text.includes("Set Location") ||
    /are you over|verify your age|checking your browser/i.test(text)
  )
    throw Error("No public price");
  const prices = text
    .split("Set Location")[0]
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => /^\$\d+(\.\d{1,2})?$/.test(x))
    .map((x) => Number(x.slice(1)));
  if (prices.length !== 1 || prices[0] !== Number(amount))
    throw Error("Ambiguous price");
  return {
    slug,
    title: title.trim(),
    cents: Math.round(prices[0] * 100),
    at: new Date().toISOString(),
  };
}
async function readPrice(browser, slug) {
  const url = origin + "/product/" + slug;
  const page = await browser.newPage({ acceptDownloads: false });
  const timeout = setTimeout(() => page.close().catch(() => {}), 18000);
  try {
    const doc = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 12000,
    });
    if (!doc.ok() || page.url() !== url) throw Error("Page unavailable");
    await page.waitForFunction(
      () =>
        document.body.innerText.includes("Set Location") ||
        /are you over|verify your age/i.test(document.body.innerText),
      null,
      { timeout: 4000 },
    );
    const fields = await page.evaluate(() => {
      const meta = (property) =>
        document.querySelector('meta[property="' + property + '"]')?.content;
      return {
        url: location.href,
        canonical: document.querySelector('link[rel="canonical"]')?.href,
        title: meta("og:title"),
        currency: meta("product:price:currency"),
        amount: meta("product:price:amount"),
        text: document.body.innerText,
      };
    });
    return verifiedPrice(slug, fields);
  } finally {
    clearTimeout(timeout);
    await page.close().catch(() => {});
  }
}
function reader(pool, download = fetchCatalog) {
  let allowed,
    active = null,
    loading,
    expires = 0;
  function bundled() {
    return JSON.parse(zlib.gunzipSync(fs.readFileSync(file)));
  }
  async function catalog() {
    if (allowed && Date.now() < expires) return [...allowed];
    if (!loading)
      loading = download()
        .then((slugs) => {
          allowed = new Set(slugs);
          expires = Date.now() + 86400000;
        })
        .catch(() => {
          allowed ??= new Set(bundled());
          expires = Date.now() + 300000;
        })
        .finally(() => {
          loading = null;
        });
    await loading;
    return [...allowed];
  }
  async function price(slug) {
    allowed ??= new Set(bundled());
    if (!allowed.has(slug)) throw Error("Unknown product");
    if (active) throw Error("Busy");
    try {
      active = pool.get().then((browser) => readPrice(browser, slug));
      return await active;
    } finally {
      active = null;
    }
  }
  return { price, catalog };
}
if (require.main === module)
  update().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { reader, parseParts, verifiedPrice };
