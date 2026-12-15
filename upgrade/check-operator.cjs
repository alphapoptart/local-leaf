const { setup } = require("./operator.cjs"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const stores = require("../data/locations.json");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "leaf-check-"));
const config = {},
  snapshots = [];
async function test() {
  for (const [chain, id, host] of [
    ["trulieve", "64985", "www.trulieve.com"],
    ["curaleaf", "59598", "curaleaf.com"],
    ["rise", "375107", "risecannabis.com"],
    ["ayr", "341643", "ayrdispensaries.com"],
  ]) {
    const { address, city } = stores.find((x) => x.id === id);
    const externalId = "test-" + id,
      menu = "https://" + host + "/",
      file = path.join(dir, id + ".json");
    const item = {
      productId: "x",
      sku: "a",
      name: "Synthetic test item",
      category: "Flower",
      regularCents: 2000,
      saleCents: 1250,
      size: "1g",
    };
    const data = {
      chain,
      storeId: externalId,
      address,
      city,
      complete: true,
      market: "medical",
      currency: "USD",
      asOf: new Date().toISOString(),
      optionCount: 2,
      productCount: 1,
      items: [item, { ...item, sku: "b", size: "2g", saleCents: null }],
    };
    config[id] = { chain, externalId, menu, file };
    fs.writeFileSync(file, JSON.stringify(data));
    snapshots.push(data);
    const endpoint = "https://example.invalid/" + id;
    let body = data;
    const remote = setup(
      { [id]: { chain, externalId, menu, endpoint } },
      { ["LEAF_" + chain.toUpperCase() + "_TOKEN"]: "test-token" },
      async (url, options) => {
        assert.equal(url, endpoint);
        assert.equal(options.redirect, "error");
        assert.equal(options.headers.Authorization, "Bearer test-token");
        return Response.json(body);
      },
    );
    assert.equal((await remote.read(id)).rows[0].price, 12.5);
    body = { ...data, items: [{ ...item, saleCents: 1100 }, data.items[1]] };
    assert.equal((await remote.read(id)).rows[0].price, 11);
    for (const invalid of [
      { asOf: "2020-01-01T00:00:00Z" },
      { asOf: new Date(Date.now() + 60000).toISOString() },
      { storeId: "wrong" },
      { city: "wrong" },
      { chain: "wrong" },
      { address: "wrong" },
      { market: "rec" },
      { complete: false },
      { productCount: 2 },
      { optionCount: 3 },
      { items: [item, item] },
      { items: [item, { ...item, sku: "c", saleCents: 2001 }] },
      { items: [item, { ...item, sku: "c", regularCents: null }] },
    ]) {
      body = { ...data, ...invalid };
      await assert.rejects(remote.read(id));
    }
  }
  const feeds = setup(config);
  for (const id of feeds.ids)
    assert.equal((await feeds.read(id)).rows[1].price, 20);
  assert.throws(() =>
    setup({ 64985: { ...config["64985"], menu: "https://example.invalid/" } }),
  );
  const read = (name) =>
    fs.readFileSync(path.join(__dirname, name + ".jsx"), "utf8");
  let failed = false,
    partial = false;
  const load = new Function(
    "document",
    "location",
    "fetch",
    "Tp",
    "Mp",
    read("listings") +
      read("locations") +
      read("providers") +
      read("menus").split("function useMenus")[0] +
      ";return loadMenu",
  )(
    {
      querySelector: (key) =>
        key.includes("operator") ? { content: feeds.ids.join(",") } : null,
    },
    { hostname: "127.0.0.1" },
    async (url) => {
      if (url.startsWith("https://potbot.co/")) {
        partial = true;
        throw Error("partial requested");
      }
      if (failed) return new Response("", { status: 503 });
      return Response.json(await feeds.read(url.split("/").pop()));
    },
    (x) => x,
    (x) => x,
  );
  for (const id of feeds.ids) {
    const store = stores.find((x) => x.id === id);
    const menu = await load(store, new AbortController().signal);
    assert.equal(menu.catalogCount, 1);
    assert.equal(menu.products.length, 2);
    assert.equal(menu.deals[0].current_price, 12.5);
    failed = true;
    partial = false;
    await assert.rejects(
      load(store, new AbortController().signal),
      /partial requested/,
    );
    assert(partial);
    failed = false;
  }
  console.log(
    "Passed four synthetic operator feeds, file and HTTPS, price changes, validation, app and partial fallback",
  );
}
test().finally(() => {
  for (const { file } of Object.values(config))
    fs.rmSync(file, { force: true });
  fs.rmdirSync(dir);
});
