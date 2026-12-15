const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const stores = require("../data/locations.json");
const links = require("./store-links.json");
const { pages, createReader, indexPages } = require("./product-index.cjs")(
  links,
);
const pool = require("./browser-pool.cjs");
async function test() {
  assert.equal(pages.size, 84);
  const tru = stores.filter((s) => /^trulieve/i.test(s.name));
  assert.equal(tru.length, 172);
  assert.equal(new Set(tru.map((x) => x.menu_url)).size, tru.length);
  for (const store of tru)
    assert.match(
      store.menu_url,
      /^https:\/\/www\.trulieve\.com\/dispensaries\/florida\/[a-z0-9-]+$/,
    );
  for (const [id, slug] of Object.entries({
    301402: "stuart",
    345452: "titusville",
    345494: "okeechobee",
    "fl-601": "pensacola-ferry-pass",
  }))
    assert(stores.find((d) => d.id === id).menu_url.endsWith("/" + slug));
  for (const [id, url] of Object.entries(links))
    assert(!stores.find((s) => s.id === id).archived);

  assert.equal(new Set(Object.values(links)).size, Object.keys(links).length);
  for (const [id, url] of Object.entries(links)) {
    const store = stores.find((d) => d.id === id);
    assert(store);
    const brand = store.name.toLowerCase().split(" ")[0];
    assert.equal(
      new URL(url).hostname,
      {
        rise: "risecannabis.com",
        curaleaf: "curaleaf.com",
        ayr: "ayrdispensaries.com",
        trulieve: "www.trulieve.com",
      }[brand],
    );
    assert.equal(new URL(url).protocol, "https:");
  }
  const id = "59598",
    menu = pages.get(id);
  const item = (path) => "<url><loc>" + menu + "/" + path + "</loc></url>";
  const good = item("flower-68/test-item-100");
  const xml =
    "<urlset><url><loc>" +
    menu +
    "</loc></url>" +
    good +
    good +
    item("discounts/old-deal-11") +
    item("flower-68/example-123?ref=wrong") +
    item("../login") +
    item("flower-68/test-201").replace(menu, pages.get("59996")) +
    "</urlset>";
  const parsed = indexPages(id, xml);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].label, "test item");
  assert.equal(parsed.items[0].price, undefined);
  assert.throws(() => indexPages(id, xml.slice(0, -10)));
  assert.throws(() => indexPages(id, xml.replaceAll(menu, pages.get("59996"))));
  let calls = 0,
    time = 0,
    status = 200;
  const reader = createReader(
    async (url, init) => {
      calls++;
      assert.equal(url, menu.replace(/menu$/, "sitemap.xml"));
      assert.equal(init.credentials, "omit");
      assert.equal(init.redirect, "error");
      return new Response(xml, {
        status,
        headers: { "Content-Type": "application/xml", "Retry-After": "90" },
      });
    },
    () => time,
  );
  await assert.rejects(reader("../outside"));
  await Promise.all([reader(id), reader(id)]);
  await reader(id);
  assert.equal(calls, 1);
  time += 300001;
  status = 429;
  await assert.rejects(reader(id));
  time += 80000;
  await assert.rejects(reader(id));
  assert.equal(calls, 2);
  time += 11000;
  status = 200;
  await reader(id);
  assert.equal(calls, 3);
  let launches = 0;
  const helper = pool(async () => {
    launches++;
    if (launches === 1) throw Error("Browser missing");
    let connected = true;
    const browser = new EventEmitter();
    browser.isConnected = () => connected;
    browser.close = async () => {
      connected = false;
      browser.emit("disconnected");
    };
    return browser;
  });
  await assert.rejects(helper.get());
  const [a, b] = await Promise.all([helper.get(), helper.get()]);
  assert.equal(a, b);
  assert.equal(launches, 2);
  await a.close();
  const c = await helper.get();
  assert.notEqual(c, a);
  await helper.close();
  assert.equal(c.isConnected(), false);
  await assert.rejects(helper.get());
  const source = fs.readFileSync(__dirname + "/menus.jsx", "utf8");
  const deadline = new Function(
    "AbortSignal",
    source.slice(
      source.indexOf("function menuDeadline"),
      source.indexOf("const localMenus"),
    ) + ";return menuDeadline",
  )({});
  const parent = new AbortController(),
    child = deadline(500, parent.signal);
  parent.abort();
  assert(child.aborted);
  const elapsed = deadline(5);
  await new Promise((r) => setTimeout(r, 20));
  assert(elapsed.aborted);
  console.log(
    "Passed store links, public index isolation, deduplication, cooldown, browser recovery and legacy timeouts",
  );
}
test();
