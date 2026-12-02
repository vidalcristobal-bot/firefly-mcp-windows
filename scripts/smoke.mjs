import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const assetRoot=await fs.mkdtemp(path.join(os.tmpdir(),'firefly-smoke-assets-'));
const client=new Client({name:'offline-smoke',version:'1.0.0'});
const transport=new StdioClientTransport({command:process.execPath,args:[path.join(root,'dist','server.js')],stderr:'pipe',env:{FIREFLY_ASSET_ROOT:assetRoot,FIREFLY_API_ENABLED:'false',FIREFLY_IMAGE_ENABLED:'false',FIREFLY_AUDIO_VIDEO_ENABLED:'false',FIREFLY_WEB_ENABLED:'false',FIREFLY_ALLOW_GENERATION:'false'},maxBufferSize:131072});
let logs=''; transport.stderr?.on('data',chunk=>{logs+=String(chunk)});
try {
  await client.connect(transport,{timeout:5000});
  const tools=await client.listTools();
  if(tools.tools.length!==16)throw new Error('Tools mismatch');
  const result=await client.callTool({name:'firefly_status',arguments:{}});
  const state=JSON.parse(result.content[0].text);
  if(state.api.enabled||state.api.connected||state.web.enabled||state.web.connected)throw new Error('Unexpected connection');
  const prepared=await client.callTool({name:'firefly_prepare_operation',arguments:{operation_id:'image.generateImagesV3Async',input:{body:{prompt:'synthetic'},content_type:'application/json'}}});
  const plan=JSON.parse(prepared.content[0].text);
  const blocked=await client.callTool({name:'firefly_execute_plan',arguments:{plan_id:plan.plan_id,confirm_execution:true,confirm_generation:true}});
  if(!blocked.isError||!blocked.content[0].text.includes('API_FAMILY_DISABLED'))throw new Error('Disabled gate failed');
  if(logs)throw new Error('Unexpected stderr');
  console.log('PASS: MCP initialize, listTools (16), status, disabled generation; no upstream connected.');
} finally {await client.close();await transport.close();await fs.rm(assetRoot,{recursive:true,force:true});}
