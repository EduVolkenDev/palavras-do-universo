import assert from "node:assert/strict";
import test from "node:test";
import { canonicalPageRedirect } from "../src/lib/seo/canonical-redirect.ts";

test("HTTP pages preserve path and exact query when upgrading to HTTPS", () => {
  for (const method of ["GET", "HEAD"]) {
    const target = canonicalPageRedirect("http://palavrasdouniverso.com/numeros/protecao?lang=pt&next=%2Fperfil", method);
    assert.equal(target.href, "https://palavrasdouniverso.com/numeros/protecao?lang=pt&next=%2Fperfil");
  }
});

test("HTTPS cannot loop and local or unrelated hosts stay unchanged", () => {
  for (const url of ["https://palavrasdouniverso.com/", "http://localhost:3001/", "http://127.0.0.1:3001/", "http://palavrasdouniverso.com.evil.example/", "http://preview.example/"]) {
    assert.equal(canonicalPageRedirect(url, "GET"), null);
  }
});

test("API traffic and mutation methods retain their existing security handling", () => {
  for (const method of ["POST", "PUT", "DELETE", "PATCH", "OPTIONS"]) {
    assert.equal(canonicalPageRedirect("http://palavrasdouniverso.com/", method), null);
  }
  for (const path of ["/api", "/api/stripe/webhook", "/api/account"]) {
    assert.equal(canonicalPageRedirect(`http://palavrasdouniverso.com${path}`, "GET"), null);
  }
});


test("proxy returns permanent redirect before session refresh", async () => {
  const { readFileSync } = await import("node:fs");
  const { default: vm } = await import("node:vm");
  const { default: ts } = await import("typescript");
  const code = ts.transpileModule(readFileSync(new URL("../src/proxy.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  const modules = {
    "./lib/seo/canonical-redirect": { canonicalPageRedirect },
    "@supabase/ssr": { createServerClient() { throw Error("redirect must precede auth"); } },
    "next/server": { NextResponse: { redirect: (url, status) => ({ location: url.href, status }) } },
  };
  vm.runInNewContext(code, { exports, require: name => modules[name], URL });
  const response = await exports.proxy({ url: "http://palavrasdouniverso.com/numeros/protecao?lang=pt", method: "GET" });
  assert.deepEqual(response.location, "https://palavrasdouniverso.com/numeros/protecao?lang=pt");
  assert.equal(response.status, 308);
});
