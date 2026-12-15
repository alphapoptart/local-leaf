const assert = require("node:assert/strict");
const { reader, parseParts, verifiedPrice } = require("./trulieve.cjs");
const slug = "sample-123",
  url = "https://www.trulieve.com/product/" + slug;
const fields = {
  url,
  canonical: url,
  title: "Sample",
  amount: "12.95",
  currency: "USD",
  text: "Sample\n$12.95\nSet Location",
};
assert.equal(verifiedPrice(slug, fields).cents, 1295);
for (const change of [
  { currency: "EUR" },
  { amount: "0" },
  { amount: "13" },
  { text: "Set Location" },
  { canonical: url + "-2" },
  { url: url + "-2" },
  { text: "Are you over 18?\n$12.95\nSet Location" },
  { text: "$12.95\n$15.00\nSet Location" },
]) {
  assert.throws(() => verifiedPrice(slug, { ...fields, ...change }));
}
const part =
  "<urlset><loc>" +
  url +
  "</loc><loc>https://example.com/product/wrong</loc></urlset>";
assert.deepEqual(parseParts([part, part]), [slug]);
assert.throws(() => parseParts([part.slice(0, -2)]));
(async () => {
  let calls = 0;
  const service = reader(null, async () => {
    calls++;
    return [slug];
  });
  await Promise.all([service.catalog(), service.catalog()]);
  assert.equal(calls, 1);
  await assert.rejects(service.price("../x"), /Unknown product/);
  const backup = reader(null, async () => {
    throw Error("Offline");
  });
  assert((await backup.catalog()).length > 1000);
  console.log(
    "Passed link allowlist, price conflict, consent, currency, duplicate and catalog recovery checks",
  );
})();
