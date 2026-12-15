// Public navigation links only. A sitemap does not assert stock, price or eligibility.
function productIndex(links, deadline = (ms) => AbortSignal.timeout(ms)) {
  const pages = new Map(
    Object.entries(links).filter(([, url]) =>
      /^https:\/\/curaleaf\.com\/shop\/florida\/[a-z0-9-]+\/menu$/.test(url),
    ),
  );
  const categories = {
    flower: "Flower",
    "pre-rolls": "Pre-rolls",
    vape: "Vapes",
    concentrates: "Concentrates",
    edibles: "Edibles",
    oral: "Oral",
    topical: "Topicals",
    accessories: "Accessories",
    apparel: "Apparel",
    tinctures: "Tinctures",
  };
  function indexPages(id, xml) {
    const url = pages.get(id);
    if (
      !url ||
      !xml.includes("<loc>" + url + "</loc>") ||
      !/<\/urlset>\s*$/.test(xml)
    )
      throw Error("Missing store index");
    const items = new Map();
    for (const [, href] of xml.matchAll(/<loc>([^<]*)<\/loc>/g)) {
      if (!href.startsWith(url + "/")) continue;
      const path = href.slice(url.length + 1);
      const result = path.match(
        /^([a-z-]+)-[0-9]+\/([a-z0-9]+(?:-[a-z0-9]+)*)-(\d+)$/,
      );
      if (!result || !Object.hasOwn(categories, result[1]) || path.length > 350)
        continue;
      const [, type, slug, key] = result;
      if (!items.has(key))
        items.set(key, {
          path,
          category: categories[type],
          label: slug.replaceAll("-", " "),
        });
    }
    if (!items.size) throw Error("Empty index");
    return {
      id,
      url,
      items: [...items.values()],
      checkedAt: new Date().toISOString(),
    };
  }
  function createReader(request = fetch, now = Date.now) {
    const pending = new Map(),
      cache = new Map();
    let blockedUntil = 0;
    async function load(id) {
      const response = await request(
        pages.get(id).replace(/menu$/, "sitemap.xml"),
        {
          credentials: "omit",
          referrerPolicy: "no-referrer",
          cache: "no-store",
          redirect: "error",
          signal: deadline(10000),
          headers: { Accept: "application/xml, text/xml" },
        },
      );
      if (
        !response.ok ||
        !/xml/i.test(response.headers.get("content-type") || "")
      ) {
        if ([429, 403].includes(response.status))
          blockedUntil =
            now() +
            Math.max(
              60000,
              (Number(response.headers.get("retry-after")) || 0) * 1000,
            );
        await response.body?.cancel();
        throw Error("Index unavailable");
      }
      const reader = response.body.getReader(),
        decode = new TextDecoder();
      let size = 0,
        text = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if ((size += value.byteLength) > 2 * 1024 * 1024) {
            await reader.cancel();
            throw Error("Index too large");
          }
          text += decode.decode(value, { stream: true });
        }
      } finally {
        reader.releaseLock();
      }
      const value = indexPages(id, text + decode.decode());
      cache.set(id, { value, until: now() + 5 * 60000 });
      return value;
    }
    return async function read(id) {
      if (!pages.has(id)) throw Error("Unknown store");
      if (cache.get(id)?.until > now()) return cache.get(id).value;
      if (pending.has(id)) return pending.get(id);
      if (blockedUntil > now() || pending.size >= 2) throw Error("Busy");
      const task = load(id).finally(() => pending.delete(id));
      pending.set(id, task);
      return task;
    };
  }
  return { pages, indexPages, createReader };
}
module.exports = productIndex;
