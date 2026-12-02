import {describe,it,expect,vi,afterEach} from 'vitest';
import {randomUUID,createHash} from 'node:crypto';
import {AssistedController,controlFingerprint,fireflyLink,describeControl,approvedAsset,type Descriptor,type BoundControl,type AssistedPort} from '../../src/hardened.js';
import type {Page} from 'playwright';
vi.mock('node:fs/promises',()=>({mkdir:vi.fn(),realpath:vi.fn(async(p:string)=>p),lstat:vi.fn(async()=>({isSymbolicLink:()=>false,isFile:()=>true,size:3})),readFile:vi.fn(async()=>Buffer.from('abc'))}));
function setup(d:Descriptor={role:'button',label:'Generate music',tag:'button',type:'',actions:['click']}) {
 const click=vi.fn(async()=>{}),fill=vi.fn(async()=>{}),setInputFiles=vi.fn(async()=>{});
 const h={click,fill,setInputFiles,setChecked:vi.fn(async()=>{}),selectOption:vi.fn(async()=>{}),dispose:vi.fn(async()=>{})};
 const c={id:randomUUID(),descriptor:d,fingerprint:controlFingerprint(d),handle:h} as unknown as BoundControl;
 let url='https://firefly.adobe.com/generate/music',current:Descriptor|null=d,duplicates=false;
 const page={url:()=>url,goto:vi.fn(async()=>null)} as unknown as Page;
 const port:AssistedPort={currentPage:()=>page,capture:async()=>duplicates?[c,c]:[c],describe:async()=>current};
 const controller=new AssistedController(()=>page,port);
 return {controller,c,click,fill,setInputFiles,page,setUrl:(s:string)=>url=s,setCurrent:(d:Descriptor|null)=>current=d,setDuplicates:()=>duplicates=true};
}
async function plan(s:ReturnType<typeof setup>,extra={}){const o=await s.controller.observe() as {observation_id:string};return await s.controller.prepare({observation_id:o.observation_id,control_id:s.c.id,action:'click',...extra}) as {plan_id:string;effect:{generation:boolean;transfer:boolean;navigation:boolean}};}
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();delete process.env.FIREFLY_ASSET_ROOT;});
describe('grounded assisted actions',()=>{
 it('observes without launching any browser and does not expose href, values or DOM',async()=>{
  const missing=new AssistedController(()=>undefined);expect(await missing.observe()).toMatchObject({reason:'LOGIN_REQUIRED'});
  const s=setup();const o=await s.controller.observe();expect(o).toMatchObject({url_origin:'https://firefly.adobe.com',controls:[{label:'Generate music'}]});expect(JSON.stringify(o)).not.toContain('href');
 });
 it('freezes without clicking and demands generation confirmation',async()=>{
  const s=setup(),p=await plan(s);expect(s.click).not.toHaveBeenCalled();expect(p.effect.generation).toBe(true);
  expect(await s.controller.execute({plan_id:p.plan_id,request_id:'request_0001',confirm_execution:true})).toMatchObject({state:'NOT_SUBMITTED'});expect(s.click).not.toHaveBeenCalled();
  expect(await s.controller.execute({plan_id:p.plan_id,request_id:'request_0001',confirm_execution:true,confirm_generation:true})).toMatchObject({state:'COMPLETED'});expect(s.click).toHaveBeenCalledTimes(1);
  expect(await s.controller.execute({plan_id:p.plan_id,request_id:'request_0001',confirm_execution:true,confirm_generation:true})).toMatchObject({state:'NOT_SUBMITTED'});expect(s.click).toHaveBeenCalledTimes(1);
 });
 it.each(['detached','changed','ambiguous','url','expiry'])('rejects stale %s target',async mode=>{
  const s=setup(),p=await plan(s);
  if(mode==='detached')s.setCurrent(null);if(mode==='changed')s.setCurrent({...s.c.descriptor,label:'Different action'});if(mode==='ambiguous')s.setDuplicates();if(mode==='url')s.setUrl('https://firefly.adobe.com/boards');if(mode==='expiry'){vi.useFakeTimers();vi.setSystemTime(Date.now()+121000);}
  expect(await s.controller.execute({plan_id:p.plan_id,request_id:'request_0002',confirm_execution:true,confirm_generation:true})).toMatchObject({state:'NOT_SUBMITTED'});expect(s.click).not.toHaveBeenCalled();
 });
 it('uncertain click runs once and blocks automatic further plans',async()=>{
  const s=setup(),p=await plan(s);s.click.mockRejectedValueOnce(new Error('SECRET_COOKIE_RAW'));
  const r=await s.controller.execute({plan_id:p.plan_id,request_id:'request_0003',confirm_execution:true,confirm_generation:true});expect(r.state).toBe('UNKNOWN');expect(JSON.stringify(r)).not.toContain('SECRET');
  expect(await s.controller.execute({plan_id:p.plan_id,request_id:'request_0004',confirm_execution:true,confirm_generation:true})).toMatchObject({state:'NOT_SUBMITTED'});expect(s.click).toHaveBeenCalledTimes(1);
 });
 it('allows only grounded same-origin navigation and makes one navigation',async()=>{
  for(const u of ['https://evil.test/music','https://firefly.adobe.com.evil.test/a','https://u:p@firefly.adobe.com/a','https://firefly.adobe.com/a?access_token=SECRET','https://firefly.adobe.com/settings','javascript:alert(1)'])expect(fireflyLink(u)).toBe(false);
  const s=setup({role:'link',label:'Generate sound effects',tag:'a',type:'',actions:['click'],href:'https://firefly.adobe.com/generate/sound-effects'}),p=await plan(s);
  expect(p.effect.navigation).toBe(true);expect(await s.controller.execute({plan_id:p.plan_id,request_id:'request_0005',confirm_execution:true})).toMatchObject({state:'COMPLETED'});expect(s.page.goto).toHaveBeenCalledTimes(1);expect(s.click).not.toHaveBeenCalled();
 });
 it('rejects unobserved select choices',async()=>{
  const s=setup({role:'combobox',label:'Model',tag:'select',type:'',actions:['select'],choices:['Firefly']});const p=await plan(s,{action:'select',value:'Caller-invented'});expect(p).toMatchObject({state:'NOT_SUBMITTED'});
 });
 it('upload validates asset root/hash and needs transfer confirmation',async()=>{
  process.env.FIREFLY_ASSET_ROOT='/approved';const sha=createHash('sha256').update('abc').digest('hex');
  await expect(approvedAsset('../secret.wav',sha)).rejects.toThrow();await expect(approvedAsset('/private.wav',sha)).rejects.toThrow();await expect(approvedAsset('clip.wav','0'.repeat(64))).rejects.toThrow();
  const s=setup({role:'textbox',label:'Upload media',tag:'input',type:'file',actions:['upload']}),p=await plan(s,{action:'upload',asset_relative_path:'clip.wav',asset_sha256:sha});expect(p.effect.transfer).toBe(true);
  expect(await s.controller.execute({plan_id:p.plan_id,request_id:'request_0006',confirm_execution:true})).toMatchObject({state:'NOT_SUBMITTED'});expect(s.setInputFiles).not.toHaveBeenCalled();
  expect(await s.controller.execute({plan_id:p.plan_id,request_id:'request_0006',confirm_execution:true,confirm_transfer:true,confirm_generation:true})).toMatchObject({state:'COMPLETED'});expect(s.setInputFiles).toHaveBeenCalledTimes(1);expect(s.setInputFiles.mock.calls[0]?.[0]).toMatchObject({name:'approved-asset.wav',mimeType:'audio/wav'});
 });
});
describe('privacy filters execute fixed DOM reader, never read private values',()=>{
 it.each(['password','email','hidden','tel'])('omits %s input',async type=>{
  const el={isConnected:true,closest:()=>null,getBoundingClientRect:()=>({width:10,height:10}),tagName:'INPUT',getAttribute:(k:string)=>k==='type'?type:null,matches:()=>false};
  vi.stubGlobal('getComputedStyle',()=>({visibility:'visible',display:'block',opacity:'1'}));
  const handle={evaluate:async(fn:Function,arg:unknown)=>fn(el,arg)};
  expect(await describeControl(handle as never)).toBe(null);
 });
 it.each(['Account','john@example.test','Accept Terms','Verify CAPTCHA','Billing','Delete board','Grant permission'])('omits sensitive %s control',async label=>{
  vi.stubGlobal('HTMLInputElement',class{});vi.stubGlobal('getComputedStyle',()=>({visibility:'visible',display:'block',opacity:'1'}));
  const el={isConnected:true,closest:()=>null,getBoundingClientRect:()=>({width:10,height:10}),tagName:'BUTTON',textContent:label,id:'',getAttribute:(k:string)=>k==='aria-label'?label:null,matches:()=>false};
  const handle={evaluate:async(fn:Function,arg:unknown)=>fn(el,arg)};expect(await describeControl(handle as never)).toBe(null);
 });
});
describe('visible upload button',()=>{
 it('clicks once and supplies exactly the approved buffer to the chooser',async()=>{
  process.env.FIREFLY_ASSET_ROOT='/approved';const sha=createHash('sha256').update('abc').digest('hex');
  const s=setup({role:'button',label:'Upload audio',tag:'button',type:'',actions:['upload']});
  const setFiles=vi.fn(async()=>{});Object.assign(s.page,{waitForEvent:vi.fn(async()=>({setFiles}))});
  const p=await plan(s,{action:'upload',asset_relative_path:'clip.wav',asset_sha256:sha});
  const r=await s.controller.execute({plan_id:p.plan_id,request_id:'chooser_0001',confirm_execution:true,confirm_generation:true,confirm_transfer:true});
  expect(r.state).toBe('COMPLETED');expect(s.click).toHaveBeenCalledTimes(1);expect(setFiles).toHaveBeenCalledTimes(1);expect(setFiles.mock.calls[0]?.[0]).toMatchObject({name:'approved-asset.wav',buffer:Buffer.from('abc')});
 });
 it('missing chooser after one click is UNKNOWN and never retries',async()=>{
  process.env.FIREFLY_ASSET_ROOT='/approved';const sha=createHash('sha256').update('abc').digest('hex');
  const s=setup({role:'button',label:'Upload audio',tag:'button',type:'',actions:['upload']});Object.assign(s.page,{waitForEvent:vi.fn(async()=>{throw Error('no chooser');})});
  const p=await plan(s,{action:'upload',asset_relative_path:'clip.wav',asset_sha256:sha});
  expect(await s.controller.execute({plan_id:p.plan_id,request_id:'chooser_0002',confirm_execution:true,confirm_generation:true,confirm_transfer:true})).toMatchObject({state:'UNKNOWN'});expect(s.click).toHaveBeenCalledTimes(1);
  expect(await s.controller.execute({plan_id:p.plan_id,request_id:'chooser_0003',confirm_execution:true,confirm_generation:true,confirm_transfer:true})).toMatchObject({state:'NOT_SUBMITTED'});expect(s.click).toHaveBeenCalledTimes(1);
 });
});
