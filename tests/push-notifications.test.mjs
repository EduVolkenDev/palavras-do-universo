import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import { transformSync } from "esbuild";

const source = transformSync(readFileSync("src/lib/push/usePushNotifications.ts", "utf8"), {
  loader: "ts", format: "cjs",
}).code;
const tick = () => new Promise(resolve => setImmediate(resolve));

async function setup({ existing = false, postOk = true, deleteOk = true, networkError = false } = {}) {
  const states = [];
  const refs = [];
  let cursor = 0;
  let refCursor = 0;
  let effect;
  let removed = 0;
  let saved = 0;
  const sub = { toJSON: () => ({ endpoint: "https://push.example.invalid/fixture" }), async unsubscribe() { removed++; return true; } };
  const registration = { pushManager: {
    getSubscription: async () => existing ? sub : null,
    subscribe: async () => sub,
  } };
  const exports = {};
  const context = {
    module: { exports }, exports,
    require: () => ({
      useState(initial) {
        const index = cursor++;
        if (!(index in states)) states[index] = initial;
        return [states[index], value => { states[index] = value; }];
      },
      useRef(initial) { const index = refCursor++; return refs[index] ??= { current: initial }; },
      useEffect(fn) { effect ??= fn; },
    }),
    navigator: { serviceWorker: { register: async () => registration, ready: Promise.resolve(registration) } },
    window: { PushManager: {}, atob: value => Buffer.from(value, "base64").toString("binary"), setTimeout: fn => fn() },
    Notification: { permission: "granted" },
    fetch: async (url, options) => {
      if (url.includes("vapid")) return { ok: true, json: async () => ({ publicKey: "dGVzdA" }) };
      if (networkError) throw new Error("offline");
      if (options.method === "POST") { saved++; return { ok: postOk }; }
      return { ok: deleteOk };
    },
  };
  runInNewContext(source, context);
  function render() { cursor = 0; refCursor = 0; return context.module.exports.usePushNotifications(); }
  render();
  effect();
  await tick();
  return { render, counts: () => ({ removed, saved }) };
}

test("push activates only after the server accepts the subscription", async () => {
  const s = await setup();
  assert.equal(await s.render().subscribe(), true);
  assert.equal(s.render().state, "granted");
  assert.equal(s.render().error, false);
  assert.equal(s.counts().saved, 1);
});

test("server and network failures roll back new subscriptions without false success", async () => {
  for (const options of [{ postOk: false }, { networkError: true }]) {
    const s = await setup(options);
    assert.equal(await s.render().subscribe(), false);
    assert.equal(s.render().state, "default");
    assert.equal(s.render().error, true);
    assert.equal(s.counts().removed, 1);
  }
});

test("a failed save never removes a pre-existing browser subscription", async () => {
  const s = await setup({ existing: true, postOk: false });
  await s.render().subscribe();
  assert.equal(s.counts().removed, 0);
});

test("failed cancellation preserves the active subscription for retry", async () => {
  const s = await setup({ existing: true, deleteOk: false });
  await s.render().unsubscribe();
  assert.equal(s.render().state, "granted");
  assert.equal(s.render().error, true);
  assert.equal(s.counts().removed, 0);
});

test("successful cancellation removes the browser subscription", async () => {
  const s = await setup({ existing: true });
  await s.render().unsubscribe();
  assert.equal(s.render().state, "default");
  assert.equal(s.render().error, false);
  assert.equal(s.counts().removed, 1);
});
