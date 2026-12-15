const assert = require("node:assert/strict");
const { validatePages } = require("./storefront.cjs"),
  stores = require("./grow-stores.json");
const locations = require("../data/locations.json");
assert.equal(Object.keys(stores).length, 26);
assert.equal(new Set(Object.values(stores).map((x) => x.store)).size, 26);
for (const [id, store] of Object.entries(stores)) {
  const d = locations.find((x) => x.id === id);
  assert(d?.name.startsWith("GrowHealthy"));
  assert(store.address.includes(parseInt(d.address).toString()));
  assert.equal(new URL(store.url).origin, "https://growhealthy.com");
}
const p = {
  _id: "one",
  Name: "Example",
  DispensaryID: "test",
  type: "Flower",
  Options: ["1g", "2g"],
  medicalPrices: [12, 19],
  medicalSpecialPrices: [10, 17],
  recPrices: [1, 1],
  productCardSpecials: [{ name: "2 for $24", menuType: "both" }],
};
const batch = {
  number: 0,
  count: 2,
  total: 2,
  store: "test",
  type: "med",
  products: [p],
};
const second = {
  ...batch,
  number: 1,
  products: [
    {
      ...p,
      _id: "two",
      Options: ["1g"],
      medicalPrices: [21],
      medicalSpecialPrices: null,
      productCardSpecials: [
        { name: "Expired", menuType: "both", endDate: "2001-02-01" },
        { name: "Current", menuType: "med" },
      ],
    },
  ],
};
const check = (first = batch, last = second) =>
  validatePages("test", [first, last]);
const rows = check();
assert.deepEqual(
  rows.map((x) => x.price),
  [10, 17, 21],
);
assert.deepEqual(
  rows.map((x) => x.promotions),
  [[], [], ["Current"]],
);
assert.throws(() => validatePages("test", [batch]));
for (const patch of [
  { store: "elsewhere" },
  { type: "rec" },
  { total: 3 },
  { number: 1 },
  { products: [] },
  { products: second.products },
])
  assert.throws(() => check({ ...batch, ...patch }));
for (const patch of [
  { medicalPrices: [5] },
  { medicalSpecialPrices: [0, 17] },
  { medicalSpecialPrices: [14, 17] },
  { DispensaryID: "elsewhere" },
  { Options: ["1g", "1g"] },
])
  assert.throws(() => check({ ...batch, products: [{ ...p, ...patch }] }));
console.log(
  "Passed 26 store mappings, completeness, price type, per-option prices, duplicate IDs, invalid and expired offers",
);
