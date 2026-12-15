// Serve a loopback-only version of the review build. This is not a public proxy.
const fs = require("node:fs"),
  http = require("node:http"),
  path = require("node:path");
const stores = require("./grow-stores.json");
const { pages, createReader } = require("./product-index.cjs")(
  require("./store-links.json"),
);
const readIndex = createReader();
const { readStore } = require("./storefront.cjs");
const root = path.join(__dirname, ".."),
  port = Number(process.env.LEAF_PORT || 4178),
  host = "127.0.0.1:" + port,
  base = "/local-leaf/";
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
  ".webp": "image/webp",
};
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw Error("Invalid port");
const pending = new Map(),
  feeds = require("./operator.cjs").configured(),
  status = new Map();
const browser = require("./browser-pool.cjs")(() =>
  require("playwright-core").chromium.launch({
    timeout: 8000,
    env: Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !/^LEAF_/i.test(k)),
    ),
    channel:
      process.env.BROWSER_CHANNEL ||
      (process.platform === "win32" ? "msedge" : undefined),
  }),
);

const sessions = require("./verification.cjs").createSessions(() =>
  require("playwright-core").chromium.launch({
    headless: false,
    channel:
      process.env.BROWSER_CHANNEL ||
      (process.platform === "win32" ? "msedge" : undefined),
    env: Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !/^LEAF_/i.test(k)),
    ),
  }),
);
function finish(res, code, type, data) {
  res.writeHead(code, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Resource-Policy": "same-origin",
  });
  res.end(data);
}
const server = http.createServer(async (req, res) => {
  const reject = (code = 404) => finish(res, code, "text/plain", "Unavailable");
  if (req.headers.host !== host) return reject(403);
  const pathname = req.url.split("?")[0];
  if (!pathname.startsWith(base)) return reject();
  const name = pathname.slice(base.length) || "index.html";
  const session = name.match(/^verification\/(open|test|end)\/([a-z0-9-]+)$/);
  if (session) {
    if (
      req.method !== "POST" ||
      req.headers.origin !== "http://" + host ||
      req.headers["sec-fetch-site"] !== "same-origin" ||
      req.headers["x-local-leaf"] !== "interactive"
    )
      return reject(403);
    try {
      const state = await sessions.run(session[1], session[2]);
      return finish(res, 200, types[".json"], JSON.stringify({ state }));
    } catch {
      return reject(503);
    }
  }
  if (req.method !== "GET" || name === "data/trulieve-links.bin")
    return reject(403);
  if (name.startsWith("product-index/")) {
    const id = name.slice("product-index/".length);
    if (
      !pages.has(id) ||
      req.headers["x-local-leaf"] !== "catalog" ||
      req.headers["sec-fetch-site"] !== "same-origin"
    )
      return reject(403);
    try {
      return finish(
        res,
        200,
        types[".json"],
        JSON.stringify(await readIndex(id)),
      );
    } catch {
      return reject(503);
    }
  }
  if (name === "coverage.json") {
    const chains = {};
    for (const chain of ["trulieve", "curaleaf", "rise", "ayr"]) {
      const ids = feeds.ids.filter((id) =>
        require("../data/locations.json").some(
          (s) => s.id === id && s.name.toLowerCase().startsWith(chain),
        ),
      );
      chains[chain] = {
        configured: ids.length,
        stores: ids.map((id) => ({
          id,
          ...(status.get(id) || { state: "not checked" }),
          ...(Date.now() - Date.parse(status.get(id)?.asOf) >= 120000
            ? { state: "expired" }
            : {}),
        })),
      };
    }
    return finish(res, 200, types[".json"], JSON.stringify(chains));
  }
  if (name.startsWith("full-menu/")) {
    const id = name.slice("full-menu/".length);
    if (
      (!Object.hasOwn(stores, id) && !feeds.ids.includes(id)) ||
      req.headers["x-local-leaf"] !== "catalog" ||
      req.headers["sec-fetch-site"] !== "same-origin"
    )
      return reject(403);
    if (!pending.has(id)) {
      const operator = feeds.ids.includes(id);
      if (
        [...pending.keys()].filter((k) => feeds.ids.includes(k) === operator)
          .length >= 2
      )
        return reject(503);
      const task = (
        operator ? feeds.read(id) : browser.get().then((b) => readStore(b, id))
      )
        .then((result) => {
          if (operator)
            status.set(id, {
              state: "verified",
              asOf: result.at,
              products: result.total,
              options: result.rows.length,
            });
          return result;
        })
        .finally(() => pending.delete(id));
      pending.set(id, task);
    }
    try {
      return finish(
        res,
        200,
        types[".json"],
        JSON.stringify(await pending.get(id)),
      );
    } catch (e) {
      if (feeds.ids.includes(id)) status.set(id, { state: "unavailable" });
      console.warn("Menu unavailable", id);
      return reject(503);
    }
  }
  if (
    !name.includes("/") &&
    !/^(index\.html|manifest\.webmanifest|icon\.svg|[a-z0-9-]+\.png)$/.test(
      name,
    )
  )
    return reject();
  if (
    !/^(?:(?:assets|data)\/)?[a-z0-9_-]+\.(?:js|css|json|png|svg|webp|woff2|webmanifest|bin|html)$/i.test(
      name,
    )
  )
    return reject();
  try {
    let body = await fs.promises.readFile(path.join(root, name));
    if (name === "index.html")
      body = body
        .toString()
        .replace(
          "</head>",
          '<meta name="leaf-verification" content="1"><meta name="leaf-index" content="1"><meta name="leaf-direct" content="' +
            Object.keys(stores).join(",") +
            '"><meta name="leaf-operator" content="' +
            feeds.ids.join(",") +
            '"></head>',
        );
    finish(
      res,
      200,
      types[path.extname(name)] || "application/octet-stream",
      body,
    );
  } catch {
    return reject();
  }
});
server.on("error", async (e) => {
  console.error(e.message);
  await Promise.all([browser.close(), sessions.close()]);
  process.exitCode = 1;
});
server.listen(port, "127.0.0.1", () =>
  console.log("Local Leaf is ready at http://" + host + base),
);
for (const event of ["SIGTERM", "SIGINT"])
  process.once(event, async () => {
    server.close();
    await Promise.all([browser.close(), sessions.close()]);
  });
