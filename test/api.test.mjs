import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import path from 'node:path';import os from 'node:os';
import {Catalog,buildTarget,applyErrata} from '../dist/api/catalog.js';import {ApiEngine} from '../dist/api/engine.js';import {AssetStore} from '../dist/api/assets.js';import {Http,allowedStorageUrl,isSignedPut,boundedResponse} from '../dist/api/http.js';
const catalog=new Catalog();
const config={enabled:true,families:{image:true,audio_video:true},allowGeneration:true,maxGenerations:100,timeoutMs:1000,minIntervalMs:0};
async function harness(t,fetcher,overrides={}){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'firefly-assets-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 await fs.writeFile(path.join(root,'image.png'),Buffer.from('89504e470d0a1a0a00000000','hex'));
 const requests=[];const http=new Http(async(url,init)=>{requests.push({url,init});assert.equal(init.redirect,'error');assert.ok(init.signal);if(String(url).includes('ims/token'))return Response.json({access_token:'TOKEN_MUST_NEVER_LEAK',expires_in:3600});return fetcher?fetcher(url,init):Response.json({outputs:[{image:{url:'https://bucket.s3.amazonaws.com/render.png'}}],access_token:'TOKEN_MUST_NEVER_LEAK'});},async()=>{});
 const assets=new AssetStore(root,1024);const engine=new ApiEngine(catalog,assets,{...config,...overrides},http,{FIREFLY_SERVICES_CLIENT_ID:'TEST_CLIENT',FIREFLY_SERVICES_CLIENT_SECRET:'TEST_SECRET'});
 return{root,assets,engine,requests};
}
test('all 29 exact official operations validate and serialize genuine HTTP methods/paths with mocked OAuth',async t=>{
 const h=await harness(t);const asset=await h.assets.register('image.png');
 assert.equal(catalog.operations.size,29);
 for(const[family,file]of [['image','image.json'],['audio_video','audio-video.json']]){
  const fixtures=JSON.parse(await fs.readFile(new URL('./fixtures/'+file,import.meta.url),'utf8'));
  for(const fixture of fixtures){const{operation_id,...input}=structuredClone(fixture);if(operation_id==='storageImageV2'){input.body=asset.id;input.content_type=asset.mime;}
   const operationId=family+'.'+operation_id;const prepared=h.engine.prepare(operationId,input);assert.equal(prepared.network_used,false);
   const result=await h.engine.execute(prepared.plan_id,{confirm_execution:true,confirm_generation:true,confirm_transfer:true,confirm_cancel:true});
   assert.notEqual(result.state,'UNKNOWN',operationId);assert.notEqual(result.state,'REJECTED',operationId);
   const expected=buildTarget(catalog.get(operationId),input);const actual=h.requests.at(-1);assert.equal(actual.url,expected.url);assert.equal(actual.init.method,catalog.get(operationId).method);
   assert.equal(actual.init.headers.Authorization,'Bearer TOKEN_MUST_NEVER_LEAK');assert.ok(!JSON.stringify(result).includes('TOKEN_MUST_NEVER_LEAK'));assert.ok(!JSON.stringify(result).includes('TEST_SECRET'));
  }
 }
 assert.equal(h.requests.filter(r=>String(r.url).includes('ims/token')).length,2); // independent family scope cache
});
test('disabled family, missing confirmations and prepare cause zero network; plans single-use',async t=>{
 const h=await harness(t,undefined,{families:{image:false,audio_video:false}});
 const p=h.engine.prepare('image.generateImagesV3Async',{body:{prompt:'Synthetic'}});assert.equal(h.requests.length,0);
 await assert.rejects(h.engine.execute(p.plan_id,{confirm_execution:true,confirm_generation:true}),/API_FAMILY_DISABLED/);assert.equal(h.requests.length,0);
 const active=await harness(t);const plan=active.engine.prepare('image.generateImagesV3Async',{body:{prompt:'Synthetic'}});
 await assert.rejects(active.engine.execute(plan.plan_id,{confirm_execution:true}),/CONFIRM_GENERATION_REQUIRED/);assert.equal(active.requests.length,0);
 await active.engine.execute(plan.plan_id,{confirm_execution:true,confirm_generation:true});await assert.rejects(active.engine.execute(plan.plan_id,{confirm_execution:true,confirm_generation:true}),/PLAN_ALREADY_USED/);
});
test('unknown transport outcome consumes plan and blocks further writes without retry',async t=>{
 const h=await harness(t,()=>{throw Error('TEST_SECRET')});const p=h.engine.prepare('image.generateImagesV3Async',{body:{prompt:'Synthetic'}});
 const result=await h.engine.execute(p.plan_id,{confirm_execution:true,confirm_generation:true});assert.equal(result.state,'UNKNOWN');assert.equal(h.requests.length,2);
 const p2=h.engine.prepare('image.generateImagesV3Async',{body:{prompt:'Synthetic'}});await assert.rejects(h.engine.execute(p2.plan_id,{confirm_execution:true,confirm_generation:true}),/UNKNOWN_REQUIRES_MANUAL_REVIEW/);
 assert.ok(!JSON.stringify(result).includes('TEST_SECRET'));assert.equal(h.requests.length,2);
});
test('multipart binds frozen asset ID to bytes; modified source rejected before provider submission',async t=>{
 const h=await harness(t);const a=await h.assets.register('image.png');
 const plan=h.engine.prepare('image.generateImagesV3Async',{content_type:'multipart/form-data',body:{request:{prompt:'Synthetic'},files:[a.id]}});
 await assert.rejects(h.engine.execute(plan.plan_id,{confirm_execution:true,confirm_generation:true}),/CONFIRM_TRANSFER_REQUIRED/);
 const result=await h.engine.execute(plan.plan_id,{confirm_execution:true,confirm_generation:true,confirm_transfer:true});assert.equal(result.state,'RESPONSE_RECEIVED');assert.ok(h.requests.at(-1).init.body instanceof FormData);
 const plan2=h.engine.prepare('image.storageImageV2',{content_type:'image/png',body:a.id});await fs.writeFile(path.join(h.root,'image.png'),'changed');
 await assert.rejects(h.engine.execute(plan2.plan_id,{confirm_execution:true,confirm_transfer:true}),/ASSET_CHANGED/);
});
test('assets cannot traverse, read arbitrary types, cross symlinks or grow beyond cap',async t=>{
 const h=await harness(t);await assert.rejects(h.assets.register('../secret.png'),/ASSET_PATH_BLOCKED/);await assert.rejects(h.assets.register('C:\\secret.png'),/ASSET_PATH_BLOCKED/);
 await fs.writeFile(path.join(h.root,'.env'),'secret');await assert.rejects(h.assets.register('.env'),/ASSET_TYPE_BLOCKED/);
 await fs.writeFile(path.join(h.root,'large.png'),Buffer.alloc(1025));await assert.rejects(h.assets.register('large.png'),/ASSET_SIZE_BLOCKED/);
 if(process.platform!=='win32'){await fs.symlink(path.join(h.root,'image.png'),path.join(h.root,'link.png'));await assert.rejects(h.assets.register('link.png'),/ASSET_PATH_BLOCKED/);}
});
test('source URLs, unknown headers and invalid paths rejected before network',()=>{
 assert.throws(()=>catalog.validate('image.generateImagesV3Async',{body:{prompt:'x'},parameters:{header:{Authorization:'secret'}}}),/SCHEMA_INVALID/);
 assert.throws(()=>buildTarget(catalog.get('image.jobResultV3'),{parameters:{path:{jobId:'../../ims'}}}),/INVALID_PATH_PARAMETER/);
 for(const url of ['http://localhost','https://127.0.0.1','https://bucket.s3.amazonaws.com.evil.test','https://user:pass@bucket.s3.amazonaws.com'])assert.equal(allowedStorageUrl(url),false);
 assert.equal(isSignedPut('https://bucket.s3.amazonaws.com/key?X-Amz-Signature=a&X-Amz-Credential=b'),true);assert.equal(isSignedPut('https://bucket.s3.amazonaws.com/key'),false);
});
test('download only by provider-issued artifact ID, no overwrite or uncontrolled paths',async t=>{
 const h=await harness(t,(url,init)=>init.method==='GET'?new Response('pngbytes'):Response.json({outputs:[{image:{url:'https://bucket.s3.amazonaws.com/render.png'}}]}));
 const p=h.engine.prepare('image.generateImagesV3Async',{body:{prompt:'Synthetic'}});const r=await h.engine.execute(p.plan_id,{confirm_execution:true,confirm_generation:true});const artifact=r.artifacts[0];
 assert.throws(()=>h.engine.prepareDownload('unissued','x.png'),/UNKNOWN_ARTIFACT/);assert.throws(()=>h.engine.prepareDownload(artifact.artifact_id,'../x.png'),/INVALID_DOWNLOAD_NAME/);
 const d=h.engine.prepareDownload(artifact.artifact_id,'test.png');await assert.rejects(h.engine.execute(d.plan_id,{confirm_execution:true}),/CONFIRM_TRANSFER_REQUIRED/);
 const saved=await h.engine.execute(d.plan_id,{confirm_execution:true,confirm_transfer:true});assert.equal(saved.state,'SAVED');assert.equal(await fs.readFile(path.join(h.root,saved.relative_path),'utf8'),'pngbytes');
});
test('bounded responses and guarded errata fail closed on upstream spec changes',async()=>{
 await assert.rejects(boundedResponse(new Response('toolarge'),3),/RESPONSE_TOO_LARGE/);
 assert.throws(()=>applyErrata({a:1},{patches:[{pointer:'/a',expected:2,replacement:3}]}),/SPEC_ERRATA_MISMATCH/);
});
