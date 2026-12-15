const assert = require("node:assert/strict");
const { chromium } = require("playwright-core"),
  fs = require("fs");
process.chdir(require("path").resolve(__dirname, ".."));
(async () => {
  const browser = await chromium.launch({
    ...(process.env.BROWSER_CHANNEL
      ? { channel: process.env.BROWSER_CHANNEL }
      : {}),
    headless: true,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 960 },
    });
    const errors = [];
    page.on(
      "pageerror",
      (e) => errors.push(e.message) && console.error(e.message),
    );
    let downloads = 0;
    page.on("request", (r) => {
      if (/menus.bin|florida.json/.test(r.url())) downloads++;
    });
    page.setDefaultTimeout(15000);
    await page.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (u.host !== "leaf.test") return route.abort();
      let path =
        "." +
        u.pathname.replace("/local-leaf/", "/") +
        (u.pathname.endsWith("/") ? "index.html" : "");
      return fs.existsSync(path) ? route.fulfill({ path }) : route.abort();
    });
    await page.goto("http://leaf.test/local-leaf/");
    await page.waitForSelector(".deal-card");
    const shot = async (name) => {
      if (process.env.SHOTS)
        await page.screenshot({ path: "../" + name + ".png" });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
    };
    await shot("home");
    await page.locator(".leafModes button").last().click();
    await shot("stores");
    let radius = page.getByLabel("Search radius");
    for (let miles of [10, 40, 250]) {
      await radius.selectOption(String(miles));
      let ids = await page
        .locator("[data-store]")
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.store));
      const expected = require("../data/locations.json").filter((d) => {
        let rad = Math.PI / 180;
        return (
          2 *
            3958.8 *
            Math.asin(
              Math.hypot(
                Math.sin(((d.latitude - 28.5383) * rad) / 2),
                Math.sqrt(
                  Math.cos(28.5383 * rad) * Math.cos(d.latitude * rad),
                ) * Math.sin(((d.longitude + 81.3792) * rad) / 2),
              ),
            ) <=
          miles
        );
      });
      assert.deepEqual(ids.sort(), expected.map((x) => x.id).sort());
      console.log(miles, ids.length);
    }
    await page.getByLabel("Search dispensaries").fill("gold flower");
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator("[data-store]").count(), 17);
    await shot("goldmobile");
    await radius.selectOption("40");
    await page.locator(".bottom-nav button").first().click();
    await page.locator(".leafModes button").nth(1).click();
    await shot("bundles");
    await page.getByLabel("Search bundles").fill("2 for $30");
    await page.locator(".bundleCard button").first().click();

    const first = page.locator(".pickInfo").first();
    const info = await first.innerText();
    for (const text of [
      "1 g",
      "Cartridge",
      "THC 92.9%",
      "CBD 0.17%",
      "$20.00 individually",
    ])
      assert(info.includes(text), info);
    assert(
      await page
        .locator(".picker")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    await shot("picker");
    await page.getByLabel("Find a product").fill("92.9%");
    assert((await first.innerText()).includes("THC 92.9%"));
    await page.getByLabel("Find a product").fill("");

    await page.locator(".pickList button[aria-label^=Add]").first().dblclick();
    await page.locator(".picker .leafCTA").click();
    await page.locator(".bottom-nav button").nth(2).click();
    await shot("cart");
    assert.equal(downloads, 1);
    await page.reload();
    await page.locator(".bottom-nav button").nth(2).click();
    await page.waitForSelector(".tripStop");

    const d = require("../data/florida.json"),
      stores = require("../data/locations.json");
    const chosen = stores
      .filter((s) => s.deal_count > 0 && !s.name.includes("Rise"))
      .slice(0, 5);
    const deals = chosen.map((s) =>
      d.deals.find((x) => x.dispensary_id === s.id && x.current_price > 0),
    );
    const items = deals.map((x) => ({ productId: x.product_id, quantity: 2 }));
    await page.evaluate(
      (rows) => localStorage.setItem("deals:cart", JSON.stringify(rows)),
      items,
    );
    await page.reload();
    await page.locator(".bottom-nav button").nth(2).click();
    await page.waitForSelector(".tripStop");
    const total = async () =>
      Math.round(
        Number(
          (await page.locator(".tripHead h2").innerText()).replace(
            /[^0-9.]/g,
            "",
          ),
        ) * 100,
      );
    const expected =
      3000 +
      deals.reduce((sum, x) => sum + Math.round(x.current_price * 100) * 2, 0);
    assert.equal(await total(), expected);
    assert.equal(await page.locator(".tripStop").count(), 6);
    const routes = () =>
      page
        .locator(".tripLinks a")
        .evaluateAll((links) => links.map((a) => a.href));
    const apple = new URL((await routes())[0]);
    assert.equal(apple.hostname, "maps.apple.com");
    assert.equal(apple.searchParams.getAll("waypoint").length, 5);
    assert.equal(apple.searchParams.get("mode"), "driving");
    const order = (await page.locator(".tripStop > p").allTextContents()).map(
      (x) => x.split(" · ")[0],
    );
    assert.deepEqual(
      [
        ...apple.searchParams.getAll("waypoint"),
        apple.searchParams.get("destination"),
      ],
      order,
    );
    assert(!apple.href.includes("Shine"));
    await shot("multi");
    await page
      .getByRole("button", { name: "Google Maps", exact: true })
      .click();
    const google = (await routes()).map((link) => new URL(link));
    assert.equal(google.length, 2);
    assert.equal(google[0].searchParams.get("waypoints").split("|").length, 3);
    assert.equal(
      google[0].searchParams.get("destination"),
      google[1].searchParams.get("origin"),
    );
    assert.equal(google[1].searchParams.get("destination"), order.at(-1));
    await page.locator('button[aria-label^="Increase"]').first().click();
    assert((await total()) > expected);
    await page.locator('button[aria-label^="Decrease"]').first().click();
    assert.equal(await total(), expected);
    await page.getByText("Remove bundle", { exact: true }).click();
    assert.equal(await total(), expected - 3000);
    await page.getByText("Clear cart", { exact: true }).click();
    await page.waitForSelector(".empty-state");

    // Exercise a launch, a resume with a changed menu, and a failed refresh.
    let reads = 0;
    await page.route("https://web-ui-prime.sweedpos.com/**", async (route) => {
      if (route.request().headers().storeid !== "43") return route.abort();
      reads++;
      if (reads > 2) return route.abort();
      const promo = {
        id: 920,
        name: "2 for $18 Example",
        isActiveBySchedule: true,
      };
      return route.fulfill({
        headers: { "Access-Control-Allow-Origin": "*" },
        json: {
          total: 1,
          pageSize: 100,
          page: 1,
          promos: reads === 1 ? [promo] : [],
          list: [
            {
              id: 71,
              name: "Refresh test",
              category: { name: "Flower" },
              variants: [
                {
                  id: 17,
                  name: "3.5 g",
                  price: reads === 1 ? 12 : 14,
                  availableQty: 5,
                  promos: [promo],
                },
              ],
            },
          ],
        },
      });
    });
    await page.reload();
    const live = page.locator('[data-deal-id="d-gf-398040-17"]');
    await live.waitFor();
    assert((await live.innerText()).includes("$12"));
    await page.locator(".leafModes button").nth(1).click();
    assert(
      (await page.locator(".bundleCard").first().innerText()).includes(
        "2 for $18",
      ),
    );
    await page.evaluate(() =>
      window.dispatchEvent(
        new PageTransitionEvent("pageshow", { persisted: true }),
      ),
    );
    await page.waitForFunction(
      () =>
        !document.querySelector(".bundleCard")?.innerText.includes("2 for $18"),
    );
    await page.locator(".leafModes button").first().click();
    assert((await live.innerText()).includes("$14"));
    await page.getByRole("button", { name: "Refresh ↻" }).click();
    await page.getByText("Goldflower refresh unavailable").waitFor();
    assert.equal(await live.count(), 0);
    assert.equal(reads, 3);
    assert.deepEqual(errors, []);
    console.log(
      "Passed directory, bundle, reload, quantity, mixed cart and both route formats",
    );
  } finally {
    await browser.close();
  }
})();
