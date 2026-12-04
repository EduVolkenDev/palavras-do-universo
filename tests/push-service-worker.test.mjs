import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const script = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const origin = "https://palavrasdouniverso.com";

function startWorker({ clients, showNotification } = {}) {
  const listeners = new Map();
  runInNewContext(script, {
    URL,
    clients,
    self: {
      addEventListener: (type, handler) => listeners.set(type, handler),
      clients,
      location: { origin },
      registration: { showNotification },
    },
  });
  return async (type, details = {}) => {
    let work;
    listeners.get(type)({ ...details, waitUntil: (promise) => { work = promise; } });
    await work;
  };
}

test("activation claims clients without touching origin caches", async () => {
  let claimed = false;
  const dispatch = startWorker({ clients: { claim: async () => { claimed = true; } } });
  await dispatch("activate");
  assert.equal(claimed, true);
});

test("valid push content and null JSON both display a notification", async () => {
  const notifications = [];
  const dispatch = startWorker({
    showNotification: async (title, options) => {
      notifications.push([title, options.body, options.data.url]);
    },
  });
  await dispatch("push", { data: { json: () => ({ title: "Hoje", body: "Abra a leitura", url: "/leitura" }) } });
  await dispatch("push", { data: { json: () => null } });
  assert.deepEqual(notifications, [
    ["Hoje", "Abra a leitura", "/leitura"],
    ["Palavras do Universo", "Sua mensagem de hoje está pronta.", "/"],
  ]);
});

test("an off-origin push link focuses the home tab when it is already open", async () => {
  let focused = false;
  const dispatch = startWorker({
    clients: {
      matchAll: async () => [{ url: origin + "/", focus: async () => { focused = true; } }],
      openWindow: () => assert.fail("The existing home tab should be focused"),
    },
  });
  await dispatch("notificationclick", {
    notification: { close() {}, data: { url: "https://example.invalid/" } },
  });
  assert.equal(focused, true);
});
