const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (file) => fs.readFileSync(__dirname + "/" + file, "utf8");
const compile = new Function(
  "fetch",
  "Tp",
  "Mp",
  read("providers.jsx") +
    read("menus.jsx").split("function useMenus")[0] +
    ";return {loadMenu,menuSource}",
);
const storeList = require("../data/locations.json");
const identity = (x) => x;
let response, request;
const { loadMenu, menuSource } = compile(
  async (url, opts) => {
    request = { url: new URL(url), opts };
    return Response.json(response);
  },
  identity,
  identity,
);
const stores = storeList.filter((s) => menuSource(s.id));
assert.equal(stores.length, 170);
assert(!stores.some((s) => s.archived));
assert.equal(
  new Set(stores.map((s) => menuSource(s.id).slice(0, 2).join())).size,
  170,
);
async function check(provider) {
  const store = stores.find((d) => menuSource(d.id)[0] === provider);
  const code = menuSource(store.id)[1];
  const readMenu = () => loadMenu(store, new AbortController().signal);
  const promo = {
    id: 5,
    name: "Example: 2-for-$30",
    isActiveBySchedule: true,
    type: "SALE",
  };
  if (["cookies", "jungle"].includes(provider)) {
    const item = {
      id: 1,
      name: "Test",
      category: "Premium Flower",
      potency_thc: { unit: "%", range: [22] },
      specials: [promo],
      variants: [
        {
          id: "size",
          quantity: 4,
          price: 18,
          regular_price: 25,
          option: "1/8oz",
          special_ids: [],
        },
      ],
    };
    response = { results: [item, item], total: 2, page: 1, pages: 1 };
    const m = await readMenu();
    assert.equal(m.products.length, 1);
    assert.equal(m.offers.length, 0);
    assert.equal(m.products[0].thc_percent, 22);
    assert.equal(request.url.searchParams.get("retailer"), code);
    item.variants[0].special_ids.push(5);
  } else {
    response = {
      page: 1,
      pageSize: 100,
      total: 1,
      promos: [promo],
      list: [
        {
          id: 1,
          name: "Test",
          category: { name: "Vapes" },
          variants: [
            {
              id: 2,
              availableQty: 1,
              price: 25,
              promoPrice: 18,
              promos: [promo],
            },
          ],
        },
      ],
    };
    await readMenu();
    assert.equal(request.opts.headers.storeid, String(code));
  }
  const m = await readMenu();
  assert.equal(request.opts.credentials, "omit");
  assert.equal(m.deals[0].current_price, 18);
  assert.equal(m.offers[0].total, 30);
  assert.deepEqual(m.offers[0].ids, [m.products[0].id]);
  response.total++;
  await assert.rejects(readMenu, /Incomplete/);
}
(async () => {
  for (const k of ["muv", "fluent", "gold", "jungle", "cookies"])
    await check(k);
  console.log(
    "Passed store mappings, prices, eligibility, duplicates and incomplete feeds",
  );
})();
