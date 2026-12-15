const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (file) => fs.readFileSync(__dirname + "/" + file, "utf8");
const compile = new Function(
  "fetch",
  "Tp",
  "Mp",
  read("listings.jsx") +
    read("locations.jsx") +
    read("providers.jsx") +
    read("menus.jsx").split("function useMenus")[0] +
    ";return {loadMenu,menuSource,insideHours,listedGrams}",
);
const storeList = require("../data/locations.json");
const identity = (x) => x;
let response, request;
const { loadMenu, menuSource, insideHours, listedGrams } = compile(
  async (url, opts) => {
    request = { url: new URL(url), opts };
    return response instanceof Response ? response : Response.json(response);
  },
  identity,
  identity,
);
for (const [label, grams] of [
  ["Sample [.75g]", 0.75],
  ["Sample 0.5g", 0.5],
  ["Sample 3.5 grams", 3.5],
  ["5 x .75g", null],
  ["1/8g", null],
  ["25mg", null],
  ["5g + 3.5g", null],
])
  assert.equal(listedGrams(label), grams);
const stores = storeList.filter((s) => menuSource(s.id));
assert.equal(
  stores.filter((s) => menuSource(s.id)[0] !== "potbot").length,
  173,
);
assert.equal(stores.length, 768);
assert(!stores.some((s) => s.archived));
assert.equal(
  new Set(stores.map((s) => menuSource(s.id).slice(0, 2).join())).size,
  stores.length,
);
const morning = "9AM - 12PM: example";
assert(
  !insideHours(morning, { longitude: -81 }, new Date("2026-12-15T03:00:00Z")),
);
assert(
  insideHours(morning, { longitude: -81 }, new Date("2026-12-15T14:01:00Z")),
);
assert(
  !insideHours(morning, { longitude: -86 }, new Date("2026-12-15T14:01:00Z")),
);
assert(
  !insideHours(morning, { longitude: -81 }, new Date("2026-12-15T17:00:00Z")),
);
assert(
  insideHours(
    "9 pm to 2 am",
    { longitude: -81 },
    new Date("2026-12-15T06:01:00Z"),
  ),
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
  if (response.list) {
    const saved = response,
      original = response.list[0];
    response = { ...saved, total: 2, list: [original, original] };
    assert.equal((await readMenu()).products.length, 1);
    response.list[1] = {
      ...original,
      variants: [{ ...original.variants[0], id: 55 }],
    };
    assert.equal((await readMenu()).products.length, 2);
    response.list[1] = {
      ...original,
      variants: [{ ...original.variants[0], price: 99 }],
    };
    await assert.rejects(readMenu, /duplicate product/);
    response = {
      ...saved,
      list: [
        { ...original, variants: [original.variants[0], original.variants[0]] },
      ],
    };
    await assert.rejects(readMenu, /Ambiguous option/);
    response = saved;
  }
  response.total++;
  await assert.rejects(readMenu, /Incomplete/);
}
(async () => {
  for (const k of ["muv", "fluent", "gold", "jungle", "cookies"])
    await check(k);
  const limitedStore = stores.find((x) => menuSource(x.id)[0] === "gold");
  response = new Response("", {
    status: 429,
    headers: { "Retry-After": "90" },
  });
  await assert.rejects(
    loadMenu(limitedStore, new AbortController().signal),
    /429/,
  );
  request = null;
  await assert.rejects(
    loadMenu(limitedStore, new AbortController().signal),
    /429/,
  );
  assert.equal(request, null);
  console.log(
    "Passed store mappings, prices, eligibility, duplicates and incomplete feeds",
  );
})();
