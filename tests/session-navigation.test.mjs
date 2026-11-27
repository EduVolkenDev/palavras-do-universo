import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { canonicalPageRedirect } from '../src/lib/seo/canonical-redirect.ts';
import ts from 'typescript';
import { getExistingSessionDestination } from '../src/lib/auth/redirect.ts';
import { getSpreadForProduct } from '../src/lib/tarot/spreads.ts';
import { PRODUCT_DEFAULT_QUESTIONS, CIRCLE_INCLUDED_PRODUCTS } from '../src/lib/product/access.ts';

const gateCode = ts.transpileModule(readFileSync(new URL('../src/components/ExistingSessionGate.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

function gate({ session = null, search = '?next=%2Fleitura%3Fproduct%3Dclareza_urgente', error = null, reject = false } = {}) {
  const redirects = [];
  const states = [];
  let effect, cleanup;
  const modules = {
    react: { useState: value => [value, next => states.push(next)], useEffect: fn => { effect = fn; } },
    'react/jsx-runtime': { jsx: () => null },
    '@/components/I18nProvider': { useI18n: () => ({ locale: 'pt-BR' }) },
    '@/lib/auth/redirect': { getExistingSessionDestination },
    '@/lib/supabase/browser': { getSupabaseBrowserClient: () => ({ auth: {
      getSession: async () => { if (reject) throw Error('Network unavailable'); return { data: { session }, error }; },
    } }) },
  };
  const exports = {};
  vm.runInNewContext(gateCode, { exports, require: name => modules[name], window: {
    location: { search, replace: value => redirects.push(value) },
  } });
  exports.default({ children: 'form' });
  cleanup = effect();
  return { redirects, states, unmount: () => cleanup?.() };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('remembered sessions skip sign-in and retain the exact requested reading', async () => {
  const app = gate({ session: { access_token: 'test-only' } });
  await settle();
  assert.deepEqual(app.redirects, ['/leitura?product=clareza_urgente']);
  assert.deepEqual(app.states, []);
});

test('signed-out sessions and auth errors show the form without bypassing authorization', async () => {
  for (const options of [{}, { session: {}, error: Error('Invalid session') }, { reject: true }]) {
    const app = gate(options);
    await settle();
    assert.deepEqual(app.redirects, []);
    assert.deepEqual(app.states, [false]);
  }
});

test('recovery, explicit sign-out and invalid-link flows are never auto-skipped', async () => {
  for (const search of ['?mode=forgot', '?mode=reset-password', '?error=link-invalido', '?signed_out=1']) {
    assert.equal(getExistingSessionDestination(search), null);
    const app = gate({ search, session: {} });
    await settle();
    assert.deepEqual(app.redirects, []);
    assert.deepEqual(app.states, [false]);
  }
});

test('remembered-session redirects reject external destinations and login loops', () => {
  for (const next of ['https://evil.invalid', '//evil.invalid', '/entrar?next=/entrar', '/auth/signout']) {
    assert.equal(getExistingSessionDestination(`?next=${encodeURIComponent(next)}`), '/meu-universo');
  }
  assert.equal(getExistingSessionDestination('?next=%2Fastrologia%2Fmapa%3Flang%3Den'), '/astrologia/mapa?lang=en');
});

test('unmounting the sign-in gate cancels its pending navigation', async () => {
  const app = gate({ session: {} });
  app.unmount();
  await settle();
  assert.deepEqual(app.redirects, []);
});

test('all twelve subscription readings keep their own product identity and card count', () => {
  const counts = { clareza_urgente: 3, caminho_3_cartas: 3, sinais_do_amor: 3, energia_da_semana: 3, mapa_do_momento: 3,
    tirada_diamante: 5, passaro_voando: 7, a_chave: 8, o_espelho: 12, cruz_celta: 10, relacionar: 4, o_paradoxo: 5 };
  const labels = new Set();
  for (const [product, count] of Object.entries(counts)) {
    const spread = getSpreadForProduct(product);
    assert.equal(spread.productKey, product);
    assert.equal(spread.positions.length, count);
    assert.ok(PRODUCT_DEFAULT_QUESTIONS[product]);
    assert.ok(CIRCLE_INCLUDED_PRODUCTS.has(product));
    labels.add(spread.shortLabel);
  }
  assert.equal(labels.size, 12);
  assert.equal(getSpreadForProduct('carta_do_dia').positions.length, 1);
});

const proxyCode = ts.transpileModule(readFileSync(new URL('../src/proxy.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;

test('session refresh forwards renewed cookies and private cache headers to the next page', async () => {
  let claimsCalls = 0;
  const requestCookies = new Map();
  const makeResponse = () => ({ cookies: { values: new Map(), set(name, value) { this.values.set(name, value); } }, headers: new Headers() });
  const modules = {
    '@supabase/ssr': { createServerClient: (_url, _key, options) => ({ auth: { getClaims: async () => {
      claimsCalls++;
      options.cookies.setAll([{ name: 'test-session', value: 'renewed', options: { path: '/' } }], {
        'Cache-Control': 'private, no-store', Pragma: 'no-cache', Expires: '0',
      });
      return { data: { claims: { sub: 'test-user' } }, error: null };
    } } }) },
    'next/server': { NextResponse: { next: makeResponse } },
    './lib/seo/canonical-redirect': { canonicalPageRedirect },
  };
  const exports = {};
  vm.runInNewContext(proxyCode, { exports, require: name => modules[name], URL, setTimeout, clearTimeout,
    process: { env: { NEXT_PUBLIC_SUPABASE_URL: 'https://test.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-public' } } });
  const request = { nextUrl: new URL('https://palavrasdouniverso.com/leitura'), url: 'https://palavrasdouniverso.com/leitura',
    method: 'GET', headers: new Headers(), cookies: { getAll: () => [...requestCookies].map(([name,value]) => ({name,value})), set: (name,value) => requestCookies.set(name,value) } };
  const response = await exports.proxy(request);
  assert.equal(claimsCalls, 1);
  assert.equal(requestCookies.get('test-session'), 'renewed');
  assert.equal(response.cookies.values.get('test-session'), 'renewed');
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(response.headers.get('Pragma'), 'no-cache');
});

test('switching products on the same reading route replaces the previous form state', async () => {
  const code = ts.transpileModule(readFileSync(new URL('../src/app/leitura/page.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: name => name === 'react/jsx-runtime'
    ? { jsx: (type, props, key) => ({ type, props, key }) }
    : { default: 'ReadingExperience' } });
  const urgent = await exports.default({ searchParams: Promise.resolve({ product: 'clareza_urgente' }) });
  const weekly = await exports.default({ searchParams: Promise.resolve({ product: 'energia_da_semana' }) });
  assert.notEqual(urgent.key, weekly.key);
  assert.equal(urgent.props.readingOnly, true);
  assert.equal(weekly.props.readingOnly, true);
});
