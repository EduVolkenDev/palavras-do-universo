import test from 'node:test';
import assert from 'node:assert/strict';
import { withNavigationPreferences } from '../src/lib/navigation/preferences.ts';
for(const locale of ['pt-BR','en']) for(const currency of ['BRL','GBP']) {
 test(`internal navigation preserves ${locale}/${currency} and target query/hash`,()=>{
  const url=new URL(withNavigationPreferences('/tiradas?product=sample#circulo',locale,currency),'https://palavrasdouniverso.com');
  assert.equal(url.searchParams.get('lang'),locale==='en'?'en':'pt');assert.equal(url.searchParams.get('currency'),currency);assert.equal(url.searchParams.get('product'),'sample');assert.equal(url.hash,'#circulo');
 });
}
test('external destinations and same-page anchors are untouched',()=>{
 for(const path of ['https://example.com/?next=%2Ffoo','//example.com/','#circulo','mailto:suporte@example.com']) assert.equal(withNavigationPreferences(path,'en','EUR'),path);
});
