import test from 'node:test';
import assert from 'node:assert/strict';
import { guardedFetch, isAllowedApiUrl } from '../dist/api-network-guard.js';
test('API destinations are exact HTTPS hosts; no userinfo, ports, loopback or lookalikes',()=>{
  for(const url of ['http://firefly-api.adobe.io','https://firefly-api.adobe.io.evil.test','https://127.0.0.1','https://firefly-api.adobe.io:444','https://user:pw@firefly-api.adobe.io']) assert.equal(isAllowedApiUrl(url),false);
  assert.equal(isAllowedApiUrl('https://ims-na1.adobelogin.com/ims/token/v3'),true);
});
test('guard never calls fetch for blocked destination, forces redirect error and timeout',async()=>{
  let calls=0;const f=guardedFetch(async (url,init)=>{calls++;assert.equal(init.redirect,'error');assert.ok(init.signal);return new Response('{"ok":true}')});
  await assert.rejects(f('https://evil.test'));assert.equal(calls,0);
  assert.deepEqual(await (await f('https://firefly-api.adobe.io/v3/images/generate')).json(),{ok:true});assert.equal(calls,1);
});
test('guard bounds streamed response before JSON parsing and cancels overflow',async()=>{
  const f=guardedFetch(async()=>new Response('x'.repeat(100)),8);
  await assert.rejects(f('https://firefly-api.adobe.io/x'),/TOO_LARGE/);
});
