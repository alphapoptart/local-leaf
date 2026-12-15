// Trusted operator exports only. Never accept source URLs or tokens from HTTP clients.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const domains = {
  trulieve: "trulieve.com",
  curaleaf: "curaleaf.com",
  rise: "risecannabis.com",
  ayr: "ayrdispensaries.com",
};
const directory = new Map(
  require("../data/locations.json").map((s) => [s.id, s]),
);
const limit = 8 * 1024 * 1024;
function safeUrl(value, domain) {
  const u = new URL(value);
  assert(u.protocol === "https:" && !u.username && !u.password && !u.port);
  if (domain)
    assert(
      (u.hostname === domain || u.hostname === "www." + domain) &&
        !u.search &&
        !u.hash,
    );
  return u.href;
}
function label(v) {
  assert(typeof v === "string" && v.trim() && v.length <= 500);
  return v.trim();
}
function normalize(entry, data, now = Date.now()) {
  const { store, chain, externalId, menu } = entry;
  assert(
    data.chain === chain &&
      data.storeId === externalId &&
      data.address === store.address &&
      data.city === store.city,
  );
  assert(
    data.complete === true &&
      data.market === "medical" &&
      data.currency === "USD",
  );
  assert(typeof data.asOf === "string" && /Z$/.test(data.asOf));
  const time = Date.parse(data.asOf);
  assert(time <= now + 5000 && now - time < 120000);
  assert(
    Array.isArray(data.items) &&
      data.items.length === data.optionCount &&
      data.optionCount > 0,
  );
  const keys = new Set(),
    products = new Set();
  const rows = data.items.map((x) => {
    const key = label(x.sku);
    assert(/^[a-zA-Z0-9._-]+$/.test(key) && !keys.has(key));
    keys.add(key);
    products.add(label(x.productId));
    const cents = x.saleCents ?? x.regularCents;
    assert(
      Number.isSafeInteger(cents) &&
        Number.isSafeInteger(x.regularCents) &&
        cents > 0 &&
        cents <= x.regularCents,
    );
    for (const v of [x.thc, x.cbd])
      assert(v == null || (Number.isFinite(v) && v >= 0 && v <= 100));
    assert(x.grams == null || (Number.isFinite(x.grams) && x.grams > 0));
    return {
      key,
      name: label(x.name),
      brand: x.brand ? label(x.brand) : chain,
      category: label(x.category),
      size: x.size ? label(x.size) : null,
      grams: x.grams ?? null,
      regular: x.regularCents / 100,
      price: cents / 100,
      thc: x.thc ?? null,
      cbd: x.cbd ?? null,
      strain: x.strain ? label(x.strain) : null,
      image: x.image ? safeUrl(x.image) : null,
      promotions: [],
    };
  });
  assert(products.size === data.productCount);
  return {
    id: store.id,
    url: menu,
    at: new Date(time).toISOString(),
    total: products.size,
    rows,
  };
}
async function snapshot(entry, request = fetch) {
  if (entry.file) {
    assert((await fs.promises.stat(entry.file)).size <= limit);
    return JSON.parse(await fs.promises.readFile(entry.file, "utf8"));
  }
  const headers = { Accept: "application/json" };
  if (entry.token) headers.Authorization = "Bearer " + entry.token;
  const res = await request(entry.endpoint, {
    redirect: "error",
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw Error("Feed unavailable");
  }
  let size = 0,
    chunks = [];
  for await (const chunk of res.body) {
    size += chunk.byteLength;
    assert(size <= limit);
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function setup(config = {}, env = process.env, request = fetch) {
  const entries = new Map(),
    seen = new Set();
  for (const [id, c] of Object.entries(config)) {
    const store = directory.get(id);
    const chain = store?.name
      .match(/^(trulieve|curaleaf|rise|ayr)\b/i)?.[1]
      .toLowerCase();
    assert(
      chain && c.chain === chain && !!c.file !== !!c.endpoint,
      "Invalid operator mapping for " + id,
    );
    const externalId = label(c.externalId),
      unique = chain + "/" + externalId;
    assert(!seen.has(unique), "Duplicate store mapping");
    seen.add(unique);
    const entry = {
      store,
      chain,
      externalId,
      menu: safeUrl(c.menu, domains[chain]),
    };
    if (c.file) {
      assert(path.isAbsolute(c.file));
      entry.file = c.file;
    } else {
      entry.endpoint = safeUrl(c.endpoint);
      entry.token = env["LEAF_" + chain.toUpperCase() + "_TOKEN"];
      assert(entry.token, "Missing server token for " + chain);
    }
    entries.set(id, entry);
  }
  return {
    ids: [...entries.keys()],
    async read(id) {
      const entry = entries.get(id);
      assert(entry);
      return normalize(entry, await snapshot(entry, request));
    },
  };
}
function configured() {
  const file = process.env.LEAF_FEEDS;
  if (!file) return setup();
  assert(path.isAbsolute(file));
  return setup(
    JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")),
  );
}
module.exports = { configured, setup };
