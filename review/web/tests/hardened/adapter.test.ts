import { describe, it, expect, vi } from 'vitest';
import path from 'node:path';
import { allowedUrl, generateOnce, privateDataDir, HardenedBrowser, type PageLike } from '../../src/hardened.js';
vi.mock('node:fs/promises', () => ({mkdir: vi.fn(async()=>undefined)}));
function fakePage(options: {clickError?:boolean, fillError?:boolean, media?:string[][]}={}) {
 const click=vi.fn(async()=>{if(options.clickError)throw new Error('secret cookie raw error');});
 const fill=vi.fn(async()=>{if(options.fillError)throw new Error('private error');});
 const button={count:async()=>1,isVisible:async()=>true,isEnabled:async()=>true,click};
 const input={count:async()=>1,fill};
 const sets=options.media||[[],[]];let n=0;
 const page={goto:vi.fn(async()=>null),url:()=> 'https://firefly.adobe.com/generate/images',locator:(s:string)=>s.includes('textarea')?input:button,evaluate:vi.fn(async()=>sets[Math.min(n++,sets.length-1)]),waitForTimeout:vi.fn(async()=>{})} as unknown as PageLike;
 return {page,click,fill};
}
describe('hardened web isolation',()=>{
 it('rejects untrusted artifact URLs and lookalike hosts',()=>{
  for(const u of ['http://firefly.adobe.com/a','https://adobe.com.evil.test/a','https://127.0.0.1/a','file:///secret','blob:https://firefly.adobe.com/a','https://u:p@adobe.com/a','https://adobe.com:8443/a'])expect(allowedUrl(u)).toBe(false);
  expect(allowedUrl('https://firefly.adobe.com/a')).toBe(true);
  expect(allowedUrl('https://assets.adobecdn.com/result.png')).toBe(true);
 });
 it('ignores caller profile and data directory overrides',()=>{
  expect(privateDataDir({LOCALAPPDATA:'C:/Private',FIREFLY_MCP_DATA_DIR:'/evil',FIREFLY_PROFILE_DIR:'/chrome'})).toBe(path.join('C:/Private','FireflyMCP','web'));
 });
 it('never clicks Generate when setup fails',async()=>{
  const p=fakePage({fillError:true});const r=await generateOnce(p.page,'image','test',1,0);
  expect(r.status).toBe('NOT_SUBMITTED');expect(p.click).not.toHaveBeenCalled();expect(JSON.stringify(r)).not.toContain('private');
 });
 it('marks uncertain click as UNKNOWN and never repeats it',async()=>{
  const p=fakePage({clickError:true});const r=await generateOnce(p.page,'video','test',1,0);
  expect(r.status).toBe('UNKNOWN');expect(r.submitted).toBe(true);expect(p.click).toHaveBeenCalledTimes(1);expect(JSON.stringify(r)).not.toContain('cookie');
 });
 it('timeout after submission is UNKNOWN, no retry',async()=>{
  const p=fakePage();const r=await generateOnce(p.page,'image','test',1,0);
  expect(r.status).toBe('UNKNOWN');expect(p.click).toHaveBeenCalledTimes(1);
 });
 it('only reports new allowlisted media, without downloading',async()=>{
  const p=fakePage({media:[['https://assets.adobecdn.com/old.png'],['https://evil.test/private','https://assets.adobecdn.com/new.png']]});
  const r=await generateOnce(p.page,'image','test',1,1000);expect(r.status).toBe('COMPLETED');expect(r.artifactUrls).toEqual(['https://assets.adobecdn.com/new.png']);expect(p.click).toHaveBeenCalledTimes(1);
 });
 it('opening manual login performs only fixed navigation and no Generate click',async()=>{
  const p=fakePage();const route=vi.fn();
  const context={route, pages:()=>[p.page], on:vi.fn(), close:vi.fn()};
  Object.assign(p.page,{setDefaultTimeout:vi.fn(),setDefaultNavigationTimeout:vi.fn()});
  const launch=vi.fn(async()=>context);
  const b=new HardenedBrowser(launch as never);await b.openLogin();
  expect(p.page.goto).toHaveBeenCalledWith('https://firefly.adobe.com/',expect.anything());expect(p.click).not.toHaveBeenCalled();expect(launch.mock.calls[0]?.[1]).toMatchObject({headless:false,acceptDownloads:false,serviceWorkers:'block'});await b.close();
 });
});
