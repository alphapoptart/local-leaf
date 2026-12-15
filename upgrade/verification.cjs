// A foreground browser for user-initiated checks only. No auth state is
// exported, persisted, sent to the client or shared with feed readers.
const stores = require("../data/locations.json"),
  links = require("./store-links.json");
function target(id) {
  const s = stores.find((x) => x.id === id);
  if (!s || s.archived) return;
  const url = links[id] || s.menu_url;
  if (
    /^Curaleaf\b/i.test(s.name) &&
    /^https:\/\/curaleaf\.com\/shop\/florida\/[a-z0-9-]+\/menu$/.test(url)
  )
    return { url, chain: "Curaleaf", id };
  if (
    /^Trulieve\b/i.test(s.name) &&
    /^https:\/\/www\.trulieve\.com\/dispensaries\/florida\/[a-z0-9-]+$/.test(
      url,
    )
  )
    return { url, chain: "Trulieve", id };
}
function classify(store, current, text) {
  const u = new URL(current);
  if (u.origin !== new URL(store.url).origin) return "different";
  if (
    /checking your browser|performing security verification|verify you are human|just a moment|captcha/i.test(
      text,
    )
  )
    return "challenge";
  if (
    u.pathname.includes("/age-gate") ||
    /are you over the age|i am 18 years|verify your age|before we get started/i.test(
      text,
    )
  )
    return "prompt";
  if (u.origin + u.pathname.replace(/\/$/, "") !== store.url)
    return "different";
  if (store.chain === "Trulieve" && /Shop At This Store/i.test(text))
    return "location";
  if (
    store.chain === "Curaleaf" &&
    /\$\d/.test(text) &&
    /products|categories|sort by/i.test(text)
  )
    return "menu";
  return "unknown";
}
function createSessions(launch) {
  const pool = new Map(),
    busy = new Set();
  async function run(action, id) {
    const store = target(id);
    if (!store || !["open", "test", "end"].includes(action))
      throw Error("Unknown request");
    const key = store.chain;
    if (busy.has(key)) throw Error("Busy");
    busy.add(key);
    try {
      let session = pool.get(key);
      if (action === "end") {
        if (session?.id === id) {
          pool.delete(key);
          await session.browser.close();
        }
        return "closed";
      }
      if (session?.id !== id || session.page.isClosed()) {
        if (action === "test") return "closed";
        if (session) await session.browser.close();
        const browser = await launch();
        try {
          const page = await browser.newPage({ acceptDownloads: false });
          session = { page, browser, id };
          pool.set(key, session);
          browser.once("disconnected", () => {
            if (pool.get(key) === session) pool.delete(key);
          });
          page.once("close", () => {
            if (pool.get(key) === session) {
              pool.delete(key);
              browser.close().catch(() => {});
            }
          });
        } catch (e) {
          await browser.close();
          throw e;
        }
      }
      const { page } = session;
      if (action === "open") {
        if (page.url() === "about:blank")
          await page.goto(store.url, {
            waitUntil: "domcontentloaded",
            timeout: 20000,
          });
        await page.bringToFront();
        return "open";
      }
      const inspect = async () =>
        classify(
          store,
          page.url(),
          await page.locator("body").innerText({ timeout: 5000 }),
        );
      const before = await inspect();
      if (before !== "menu" && before !== "location") return before;
      await page.reload({ waitUntil: "domcontentloaded", timeout: 20000 });
      await page.waitForTimeout(2500);
      return await inspect();
    } finally {
      busy.delete(key);
    }
  }
  async function close() {
    const sessions = [...pool.values()];
    pool.clear();
    await Promise.allSettled(sessions.map((x) => x.browser.close()));
  }
  return { run, close };
}
module.exports = { target, classify, createSessions };
