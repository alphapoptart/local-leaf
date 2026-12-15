// Local fixtures only. Run with the same BROWSER_CHANNEL as check.cjs.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const { chromium } = require("playwright-core");
process.chdir(path.join(__dirname, ".."));
const headers = { "Access-Control-Allow-Origin": "*" };
const site = "https://leaf.test/local-leaf/";
const url = "https://potbot.co/dispensary/rise-orlando-32818";
let price = 19,
  wrong = false,
  missingArchive = false,
  fail = false,
  broken = true,
  late = false,
  released;
function pageHtml() {
  const metadata = {
    "@type": "MedicalBusiness",
    name: "RISE Orlando",
    url,
    address: {
      addressRegion: "FL",
      streetAddress: wrong
        ? "Another store"
        : "Good Homes Rd. 725, Orlando, FL 32818",
    },
  };
  const row = (title, amount) =>
    '<a class="item" data-price="999"><span class="item-name">' +
    title +
    '</span><span class="item-price sale">$' +
    amount +
    '</span><span class="item-orig">$40</span><span class="item-thc">THC 25%</span></a>';
  return (
    '<html><head><script type="application/ld+json">' +
    JSON.stringify(metadata) +
    '</script></head><body><section class="page-section"><h2>flower <span>8</span></h2>' +
    row("Example Mint 3.5g", price) +
    row("Example Mint 3.5g", price) +
    row("Ambiguous size", 14) +
    row("Ambiguous size", 20) +
    row("Invalid", "--") +
    '</section><section class="page-section"><h2>RISE Deals <span>3</span></h2><div class="item-deal"><span class="item-name">Check participating stores</span><span class="item-end">ends today</span></div><div class="item-deal"><span class="item-name">Expired example</span><span class="item-end">ended</span></div></section><img src="https://must-not-load.test/image"><script>window.called=true</script></body></html>'
  );
}
(async () => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || undefined,
  });
  try {
    let p = await browser.newPage({ viewport: { width: 375, height: 812 } });
    p.setDefaultTimeout(10000);
    const errors = [];
    const requests = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() =>
      localStorage.setItem(
        "deals:location",
        JSON.stringify({
          name: "Orlando",
          source: "manual",
          latitude: 28.5383,
          longitude: -81.3792,
          radiusMiles: 10,
        }),
      ),
    );
    await p.route("**/*", async (route) => {
      const r = route.request(),
        u = new URL(r.url());
      if (r.url().startsWith(site)) {
        let file =
          "." +
          u.pathname.slice("/local-leaf".length) +
          (u.pathname.endsWith("/") ? "index.html" : "");
        if (missingArchive && /menus\.bin|florida\.json/.test(file))
          return route.abort();
        return fs.existsSync(file)
          ? route.fulfill({ path: file })
          : route.abort();
      }
      if (u.hostname === "must-not-load.test")
        errors.push("Untrusted page loaded a resource");
      if (u.hostname === "photo.test")
        return broken
          ? route.abort()
          : route.fulfill({ path: "icon-192.png", contentType: "image/png" });
      if (r.url().includes("potbot.co/dispensary/") || r.headers().storeid)
        requests.push(r.url());
      if (fail) return route.abort();
      if (r.url() === url)
        return route.fulfill({
          contentType: "text/html",
          headers,
          body: pageHtml(),
        });
      const key = r.headers().storeid;
      if (key === "320" || key === "662") {
        if (late && key === "662")
          await new Promise((resolve) => (released = resolve));
        const promo = {
          id: 201,
          name: "2 for $27 Example",
          isActiveBySchedule: true,
        };
        const v = {
          id: 1,
          availableQty: 10,
          name: "3.5 g",
          unitSize: { unitAbbr: "G", value: 3.5 },
          labTests: { thc: { unitAbbr: "%", value: [25] } },
          images: ["https://photo.test/" + (broken ? "no" : "yes")],
          price: 29,
          promos: [promo],
        };
        return route.fulfill({
          headers,
          json: {
            page: 1,
            total: 1,
            pageSize: 100,
            promos: [promo],
            list: [
              {
                id: 2,
                name: "Moonrise example " + key,
                category: { name: "Flower" },
                variants: [v],
              },
            ],
          },
        });
      }
      return route.abort();
    });
    const status = () =>
      p.waitForFunction(
        () =>
          document.querySelector(".feedBar button:last-child:enabled") &&
          /checked at|refresh unavailable/.test(
            document.querySelector(".feedBar")?.innerText,
          ),
      );
    const refresh = async () => {
      await p.locator(".feedBar button").last().click();
      await status();
    };
    const modes = p.locator(".leafModes button");
    const q = p.getByLabel("Search listings", { exact: true });
    const results = p.locator(".deal-card"),
      live = p.locator('[data-deal-id^="d-live-375107-"]');
    await p.goto(site);
    await status();
    await q.fill("Curaleaf qxymissing");
    await p.getByRole("button", { name: "Check nearby store menus" }).click();
    assert.equal(
      await p.getByLabel("Search dispensaries").inputValue(),
      "Curaleaf",
    );
    assert((await p.locator(".indexOpen").count()) > 0);
    await modes.first().click();
    await q.fill("RISE 25% THC under $20");
    await live.first().waitFor();
    assert.equal(await live.count(), 1);
    assert.equal(await results.count(), 1);
    assert.match(await live.innerText(), /\$19/);
    assert.match(await live.innerText(), /Via PotBot/);
    assert(!(await p.evaluate(() => window.called)));
    await q.fill("RISE under $19");
    await live.waitFor({ state: "detached" });
    await q.fill("RISE 25% THC");
    await live.waitFor();
    await live.locator("button[aria-label^=Add]").click();
    await p.locator(".shopCart").click();
    await p.waitForFunction(() =>
      document.querySelector(".tripHead h2")?.textContent.includes("$19"),
    );
    price = 24;
    await p.evaluate(() =>
      dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })),
    );
    await p.waitForFunction(() =>
      document.querySelector(".tripHead h2")?.textContent.includes("$24"),
    );
    wrong = true;
    await p.evaluate(() => dispatchEvent(new Event("online")));
    await p.waitForFunction(() =>
      document.querySelector("main")?.innerText.includes("Price unavailable"),
    );
    assert.match(await p.locator(".tripHead h2").innerText(), /^\$0/);
    assert.match(await p.locator("main").innerText(), /Example Mint/);
    wrong = false;
    await modes.last().click();
    await status();
    const failedCard = p.locator('[data-store="375107"]');
    const retry = failedCard.getByRole("button", { name: "Retry this menu" });
    await retry.waitFor();
    requests.length = 0;
    await retry.click();
    await failedCard.getByText(/Partial menu checked/).waitFor();
    assert.deepEqual(requests, [url]);
    assert.match(
      await failedCard.locator("a").getAttribute("href"),
      /risecannabis\.com.*6056\/medical-menu/,
    );
    assert.equal(await retry.count(), 0);
    await modes.nth(0).click();
    await refresh();
    await modes.nth(2).click();
    await p.getByLabel("Search chain offers").fill("rise");
    assert.equal(await p.locator(".reportedOffers article").count(), 1);
    assert(
      !/Expired example/.test(await p.locator(".reportedOffers").innerText()),
    );
    await modes.first().click();
    await q.fill("MUV Moonrise 3.5g");
    await results.first().waitFor();
    await results.first().getByText("Category illustration").waitFor();
    broken = false;
    await refresh();
    const photo = results.first().locator("img.product-photo");
    await photo.scrollIntoViewIfNeeded();
    await p.waitForFunction(
      () =>
        document.querySelector(".deal-card img.product-photo")?.naturalWidth >
        1,
    );
    await results.first().getByText("View details").click();
    await p.locator(".detail-visual .ready img").waitFor();
    await p.keyboard.press("Escape");
    late = true;
    await refreshAfterDelay();
    async function refreshAfterDelay() {
      await p.locator(".feedBar button").last().click();
      await modes.nth(1).click();
      await p
        .locator(".bundleCard:has(.sourceTag.live) button")
        .first()
        .click();
      await p.locator(".picker button[aria-label^=Add]").first().click();
      assert.equal(typeof released, "function");
      late = false;
      released();
      await status();
      await p.getByText("1 of 2 selected").waitFor();
      await p.locator(".picker button[aria-label^=Remove]").first().click();
      await p.getByText("0 of 2 selected").waitFor();
      await p.keyboard.press("Escape");
      await p.locator(".picker").waitFor({ state: "detached" });
    }
    missingArchive = true;
    await p.reload();
    await status();
    await p.getByText("Archive unavailable", { exact: true }).waitFor();
    await q.fill("Example Mint");
    await live.waitFor();
    assert.match(await live.innerText(), /\$24/);
    missingArchive = false;
    await refresh();
    await p
      .getByText("Archive unavailable", { exact: true })
      .waitFor({ state: "detached" });
    fail = true;
    await refresh();
    await p.getByText("Menu refresh unavailable", { exact: true }).waitFor();
    await live.waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
    console.log(
      "Passed address mismatch, duplicate prices, search, price changes, expiry, photos, delayed bundles, offline cart and archive recovery",
    );
  } finally {
    await browser.close();
  }
})();
