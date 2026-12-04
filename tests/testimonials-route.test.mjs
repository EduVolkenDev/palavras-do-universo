import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const source=await readFile(new URL('../src/app/api/testimonials/route.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function harness({configured=true,error=null,rows=[]}={}) {
 const filters=[];
 const query={select(){return this},eq(key,value){filters.push([key,value]);return this},order(){return this},limit(){return Promise.resolve({data:rows,error})}};
 const exports={};
 vm.runInNewContext(code,{exports,require(name){
  if(name==='next/server')return {NextResponse:{json:Response.json}};
  if(name==='@/lib/supabase/server')return {hasSupabaseConfig:()=>configured,getSupabaseAdmin:()=>({from:()=>query})};
  throw new Error(name);
 }});
 return {GET:exports.GET,filters};
}
test('public testimonials fail closed for missing configuration, empty data and database errors',async()=>{
 for(const options of [{configured:false},{rows:[]},{error:{message:'test database failure'}}]) {
  const {GET}=harness(options);const response=await GET();assert.equal(response.status,options.error?500:200);assert.deepEqual(await response.json(),{testimonials:[]});
 }
});
test('publication and consent are required, but missing scores never become synthetic five-star reviews',async()=>{
 const {GET,filters}=harness({rows:[{id:'test',display_name:'Test fixture',resonance_score:null,message:'Synthetic QA only'},{id:'test-rated',resonance_score:4,message:'Synthetic QA only'}]});
 const response=await GET();assert.equal(response.status,200);
 const body=await response.json();assert.equal(body.testimonials[0].stars,null);assert.equal(body.testimonials[1].stars,4);
 assert.deepEqual(filters,[['status','published'],['allow_testimonial',true]]);
 // These predicates control visibility; they are not evidence of authorship.
});
