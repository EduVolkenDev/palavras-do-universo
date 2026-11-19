import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/components/DiarySessionBridge.tsx', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
function harness(user = { email: 'owner@example.invalid', email_confirmed_at: 'yes' }) {
  let listener;
  const replies = [];
  const calls = [];
  const parent = { postMessage: (data, origin) => replies.push({ data, origin }) };
  const window = { parent, addEventListener: (_, fn) => { listener = fn; }, removeEventListener: () => {} };
  const client = { auth: {
    getUser: async () => ({ data: { user }, error: null }),
    getSession: async () => ({ data: { session: { access_token: 'source-secret-token' } }, error: null }),
  } };
  const modules = {
    react: { useEffect: fn => fn(), useState: value => [value, () => {}] },
    'react/jsx-runtime': { jsx: () => null },
    '@/lib/supabase/browser': { getSupabaseBrowserClient: () => client },
    '@/lib/auth/redirect': {},
  };
  const exports = {};
  vm.runInNewContext(code, { exports, window, AbortSignal,
    require: name => modules[name],
    fetch: async (url, options) => { calls.push({ url, options }); return { ok: true, json: async () => ({ tokenHash: 'a'.repeat(64), tokenType: 'magiclink' }) }; },
  });
  exports.DiarySessionBridge();
  return { replies, calls, parent, emit: event => listener(event) };
}
const request = app => ({ source: app.parent, origin: 'https://diario.palavrasdouniverso.com', data: { type: 'du:session-request', nonce: 'a'.repeat(32) } });

test('platform bridge accepts only its Diary parent and never sends the platform access token', async () => {
  const app = harness();
  await app.emit({ ...request(app), origin: 'https://evil.invalid' });
  await app.emit({ ...request(app), source: {} });
  await app.emit({ ...request(app), data: { ...request(app).data, nonce: 'bad' } });
  assert.equal(app.calls.length, 0);
  await app.emit(request(app));
  assert.equal(app.calls.length, 1);
  assert.equal(app.calls[0].options.headers.Authorization, 'Bearer source-secret-token');
  const result = app.replies.at(-1);
  assert.equal(result.origin, 'https://diario.palavrasdouniverso.com');
  assert.equal(result.data.status, 'connected');
  assert.doesNotMatch(JSON.stringify(result), /source-secret-token/);
  await app.emit(request(app));
  assert.equal(app.calls.length, 1);
});

test('signed-out and unverified platform accounts do not receive a Diary login token', async () => {
  for (const [user, status] of [[null, 'signed-out'], [{ email: 'owner@example.invalid' }, 'verification-required']]) {
    const app = harness(user);
    await app.emit(request(app));
    assert.equal(app.replies.at(-1).data.status, status);
    assert.equal(app.calls.length, 0);
  }
});

test('an existing matching Diary session is preserved', async () => {
  const app = harness();
  const event = request(app); event.data.currentEmail = 'owner@example.invalid';
  await app.emit(event);
  assert.equal(app.replies.at(-1).data.status, 'current');
  assert.equal(app.calls.length, 0);
});
