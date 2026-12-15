const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { target, classify, createSessions } = require("./verification.cjs");
const test = target("59996");
assert.equal(target("363343"), undefined);
assert.equal(target("../unknown"), undefined);
assert.equal(classify(test, test.url, "Are you over the age of 18"), "prompt");
assert.equal(
  classify(test, test.url, "Performing security verification"),
  "challenge",
);
assert.equal(
  classify(
    test,
    "https://curaleaf.com/shop/arizona/other/menu",
    "Products $19",
  ),
  "different",
);
assert.equal(classify(test, test.url, "Products $19"), "menu");
(async () => {
  let launches = 0,
    reloads = 0,
    current = "about:blank",
    text = "Verify your age";
  const sessions = createSessions(async () => {
    launches++;
    const page = Object.assign(new EventEmitter(), {
      isClosed: () => false,
      url: () => current,
      goto: async (u) => {
        current = u;
      },
      bringToFront: async () => {},
      locator: () => ({ innerText: async () => text }),
      reload: async () => {
        reloads++;
      },
      waitForTimeout: async () => {},
    });
    return Object.assign(new EventEmitter(), {
      newPage: async () => page,
      close: async () => {},
    });
  });
  assert.equal(await sessions.run("test", test.id), "closed");
  assert.equal(await sessions.run("open", test.id), "open");
  assert.equal(await sessions.run("test", test.id), "prompt");
  assert.equal(reloads, 0);
  text = "Products $10";
  assert.equal(await sessions.run("test", test.id), "menu");
  assert.equal(reloads, 1);
  assert.equal(launches, 1);
  await sessions.run("end", test.id);
  assert.equal(await sessions.run("test", test.id), "closed");
  console.log(
    "Passed Florida store isolation, same-session reload, prompt handling and teardown",
  );
})();
