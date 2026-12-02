import test from 'node:test';
import assert from 'node:assert/strict';
import { FireflyService, summary, artifactUrl, safeError } from '../dist/service.js';
import { configSchema, loadConfig } from '../dist/config.js';
import { imageInput, videoInput } from '../dist/schemas.js';
const base={mode:'api',request_id:'request_001',prompt:'Synthetic landscape',confirm_generation:true};
const wrapped=data=>({content:[{type:'text',text:JSON.stringify(data)}]});
const config=overrides=>configSchema.parse({apiEnabled:true,webEnabled:true,allowGeneration:true,minIntervalMs:0,...overrides});
function harness(result={ok:true,outputs:[{url:'https://firefly-api.adobe.io/artifact/image.png'}]},overrides={}) {
  const calls=[];let factories=0,closed=0;
  const service=new FireflyService(config(overrides),async mode=>{factories++;return {call:async (name,args,timeout)=>{calls.push({mode,name,args,timeout});return typeof result==='function'?result(name,args):wrapped(result)},close:async()=>{closed++}}});
  return {service,calls,factories:()=>factories,closed:()=>closed};
}
test('defaults are disabled; status and capabilities never construct upstreams',async()=>{
  let constructed=0;const s=new FireflyService(loadConfig({}),async()=>{constructed++;throw Error('must not connect')});
  s.status();s.capabilities();
  await assert.rejects(s.generate('image',base),/MODE_DISABLED/);
  await assert.rejects(s.openLogin({confirm_open_browser:true}),/MODE_DISABLED/);
  assert.equal(constructed,0);
});
test('boolean configuration fails closed instead of accepting yes or 1',()=>{
  assert.throws(()=>loadConfig({FIREFLY_API_ENABLED:'yes'}));
  assert.throws(()=>loadConfig({FIREFLY_API_ENABLED:'1'}));
});
test('strict input rejects unknown fields, paths, URLs, counts and missing consent',()=>{
  for(const bad of [{path:'../../secret'}, {url:'http://127.0.0.1'}, {outputDir:'C:\\private'}, {confirm_generation:false},{count:5},{size:'invented'}, {prompt:'x'.repeat(1025)}]) assert.equal(imageInput.safeParse({...base,...bad}).success,false);
  assert.equal(imageInput.safeParse({...base,confirm_generation:undefined}).success,false);
  assert.equal(videoInput.safeParse({...base,first_frame_image:{path:'secret'}}).success,false);
});
test('generation switch is independent of mode enablement',async()=>{
  const h=harness(undefined,{allowGeneration:false});await assert.rejects(h.service.generate('image',base),/GENERATION_DISABLED/);assert.equal(h.factories(),0);
});
test('API forwards real tool and strict parameters, never inline downloads, strips secrets',async()=>{
  const h=harness({ok:true,tokenPreview:'secret-token',access_token:'secret',outputs:[{url:'https://firefly-api.adobe.io/image.png'}]});
  const r=await h.service.generate('image',base);
  assert.deepEqual(h.calls[0].args,{prompt:base.prompt,size:'square_1024',num_variations:1,return_inline_image:false});
  assert.equal(h.calls[0].name,'firefly_generate_image');assert.equal(r.state,'COMPLETED');
  assert.ok(!JSON.stringify(r).includes('secret')); assert.ok(!JSON.stringify(h.service.status()).includes(base.prompt));
});
test('duplicate IDs and session generation budgets prevent redispatch',async()=>{
  const h=harness(undefined,{maxGenerations:1});await h.service.generate('image',base);
  await assert.rejects(h.service.generate('image',base),/DUPLICATE_REQUEST_ID/);
  await assert.rejects(h.service.generate('image',{...base,request_id:'request_002'}),/GENERATION_LIMIT/);
  assert.equal(h.calls.length,1);
});
test('concurrent submissions rejected instead of queued or sent twice',async()=>{
  let resolve;const h=harness(()=>new Promise(r=>{resolve=r}));
  const first=h.service.generate('image',base);await new Promise(r=>setImmediate(r));
  await assert.rejects(h.service.generate('image',{...base,request_id:'request_002'}),/BUSY/);
  resolve(wrapped({ok:true,outputs:[{url:'https://firefly-api.adobe.io/x'}]}));await first;
  assert.equal(h.calls.length,1);
});
test('timeout or backend error yields UNKNOWN, closes connection and blocks future generation',async()=>{
  const h=harness(()=>{throw new Error('secret-credential-in-error')});
  const r=await h.service.generate('video',base);assert.equal(r.state,'UNKNOWN');assert.equal(h.closed(),1);
  await assert.rejects(h.service.generate('video',{...base,request_id:'request_002'}),/UNCERTAIN_PREVIOUS_GENERATION/);
  assert.equal(h.calls.length,1);assert.ok(!JSON.stringify(r).includes('secret'));
});
test('job status polls only stored Adobe URL; caller cannot provide URLs',async()=>{
  const h=harness((name,args)=>wrapped(name==='firefly_generate_video'?{jobId:'job-1',statusUrl:'https://firefly-api.adobe.io/v3/status/job-1'}:{succeeded:true,outputs:[{url:'https://firefly-api.adobe.io/video.mp4'}]}));
  const submitted=await h.service.generate('video',base);assert.equal(submitted.state,'SUBMITTED');assert.ok(!('statusUrl' in submitted));
  await assert.rejects(h.service.jobStatus({request_id:base.request_id,status_url:'https://evil.example'}));
  const done=await h.service.jobStatus({request_id:base.request_id});assert.equal(done.state,'COMPLETED');assert.equal(h.calls[1].args.return_inline_image,false);
});
test('provider job URL outside exact Firefly host fails closed',async()=>{
  const h=harness({jobId:'job',statusUrl:'https://evil.adobe.io/job'});const r=await h.service.generate('video',base);assert.equal(r.state,'UNKNOWN');
});
test('web forwards only prompt/count; unknown latch and login failure are explicit',async()=>{
  const h=harness({status:'UNKNOWN',submitted:true,artifactUrls:[]});
  const r=await h.service.generate('image',{...base,mode:'web'});assert.equal(r.state,'UNKNOWN');assert.deepEqual(h.calls[0].args,{prompt:base.prompt,count:1});
  const fail=harness({status:'unavailable'});await assert.rejects(fail.service.openLogin({confirm_open_browser:true}),/UPSTREAM_CONNECTION_FAILED/);
  const good=harness({status:'opened'});assert.equal((await good.service.openLogin({confirm_open_browser:true})).status,'MANUAL_LOGIN_REQUIRED');
});
test('response bounds and artifact URLs reject secret injection and arbitrary destinations',()=>{
  assert.throws(()=>summary({content:[{type:'text',text:'x'.repeat(131073)}]}),/RESPONSE_TOO_LARGE/);
  assert.equal(artifactUrl('https://127.0.0.1/x'),undefined);assert.equal(artifactUrl('https://adobe.io.evil.test/x'),undefined);
  assert.equal(artifactUrl('https://user:password@adobe.io/x'),undefined);assert.equal(artifactUrl('https://adobe.io/x?access_token=secret'),undefined);
  assert.equal(safeError(new Error('raw-secret')),'OPERATION_FAILED');
});
test('rate limiter has no sleeping queue',async()=>{
  const h=harness(undefined,{minIntervalMs:10000});await h.service.generate('image',base);
  await assert.rejects(h.service.generate('image',{...base,request_id:'request_002'}),/RATE_LIMITED/);
});
