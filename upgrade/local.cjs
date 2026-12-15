// Serve a loopback-only version of the review build. This is not a public proxy.
const fs = require("node:fs"),
  http = require("node:http"),
  path = require("node:path");
const { chromium } = require("playwright-core");
const stores = require("./grow-stores.json");
const { readStore } = require("./storefront.cjs");
const root = path.join(__dirname, ".."),
  port = 4178,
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
const pending = new Map();
let browser;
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
  if (req.headers.host !== host || req.method !== "GET") return reject(403);
  const pathname = req.url.split("?")[0];
  if (!pathname.startsWith(base)) return reject();
  const name = pathname.slice(base.length) || "index.html";
  if (name.startsWith("full-menu/")) {
    const id = name.slice("full-menu/".length);
    if (
      !Object.hasOwn(stores, id) ||
      req.headers["x-local-leaf"] !== "catalog" ||
      req.headers["sec-fetch-site"] !== "same-origin"
    )
      return reject(403);
    if (!pending.has(id)) {
      if (pending.size >= 2) return reject(429);
      const task = readStore(browser, id).finally(() => pending.delete(id));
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
      console.warn("Store", id, e.message.split("\n")[0]);
      return reject(503);
    }
  }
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
          '<meta name="leaf-direct" content="' +
            Object.keys(stores).join(",") +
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
(async () => {
  browser = await chromium.launch({
    channel:
      process.env.BROWSER_CHANNEL ||
      (process.platform === "win32" ? "msedge" : undefined),
  });
  server.on("error", async (e) => {
    console.error(e.message);
    await browser.close();
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () =>
    console.log("Local Leaf is ready at http://" + host + base),
  );
  for (const event of ["SIGTERM", "SIGINT"])
    process.once(event, async () => {
      server.close();
      await browser.close();
    });
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
