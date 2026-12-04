import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const baseUrl = process.env.PDU_QA_URL || 'http://localhost:3007';
const out = process.env.PDU_QA_OUT_DIR || '../trust-qa';
await mkdir(out, {recursive:true});
const browser = await chromium.launch({headless:true, executablePath:process.env.PDU_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"});
const results=[];
try {
 for (const width of [390,1440]) for (const lang of ['pt','en']) {
  for (const state of ['loading','empty','error','success','malformed']) {
   const page=await browser.newPage({viewport:{width,height:844}});
   const errors=[]; page.on('pageerror',e=>errors.push(e.message));
   await page.route('https://**/*',r=>r.abort());
   await page.route('**/api/testimonials', async r=> {
    if(state==='loading') { await new Promise(resolve=>setTimeout(resolve,5000)); if(page.isClosed())return; }
    await r.fulfill({status:state==='error'?500:200,contentType:'application/json',body:JSON.stringify({testimonials:state==='success'?[{id:'qa-synthetic',name:'QA fixture',location:'Test only',stars:4,text:'Synthetic QA fixture. Not a customer testimonial.'}]:state==='malformed'?[null,{stars:1000000,text:{}}]:[]})});
   });
   await page.goto(`${baseUrl}/?lang=${lang}#circulo`,{waitUntil:'domcontentloaded'});
   await page.getByRole('button', {name: /^(Somente essenciais|Essential only)$/}).click();
   await page.waitForTimeout(state==='loading'?300:800);
   await page.waitForSelector('.pdu-home-feedback', {state:'attached'});
   const carousel=page.locator('.pdu-testimonials__carousel');
   assert.equal(await carousel.count(),state==='success'?1:0,`${lang}/${width}/${state}`);
   assert.equal(await page.getByText('editorial-camila').count(),0);
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
   assert.equal(overflow,false,`overflow ${lang}/${width}/${state}`);
   assert.deepEqual(errors,[],`${lang}/${width}/${state}`);
   if(['empty','success'].includes(state)) {
    await page.locator('.pdu-home-feedback').evaluate(el => el.scrollIntoView());
    await page.waitForTimeout(500);
    await page.screenshot({path:`${out}/reading-${lang}-${width}-${state}.png`});
   }
   results.push({route:'leitura',width,lang,state,overflow,errors});await page.close();
  }
  for(const route of ['numeros','numeros/sabedoria','numeros/praticar']) {
   const page=await browser.newPage({viewport:{width,height:844}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('https://**/*',r=>r.abort());
   await page.goto(`${baseUrl}/${route}?lang=${lang}`,{waitUntil:'domcontentloaded'});
   await page.getByRole('button', {name: /^(Somente essenciais|Essential only)$/}).click();
   await page.waitForFunction(() => !/Escolhendo o código|Choosing today|Preparando a sugestão|Preparing today/.test(document.body.innerText));
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
   assert.equal(overflow,false,`overflow ${route}/${lang}/${width}`);assert.deepEqual(errors,[]);
   await page.screenshot({path:`${out}/${route.replaceAll('/','-')}-${lang}-${width}.png`,fullPage:true});
   results.push({route,width,lang,overflow,errors});await page.close();
  }
 }
} finally {await browser.close();await writeFile(`${out}/results.json`,JSON.stringify(results,null,2));}
console.log(`${results.length} trust QA scenarios passed`);
