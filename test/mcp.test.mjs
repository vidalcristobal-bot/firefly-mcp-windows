import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../dist/server.js';
import { FireflyService } from '../dist/service.js';
import { configSchema } from '../dist/config.js';
test('actual MCP SDK validates schemas and never dispatches rejected calls',async()=>{
  const calls=[];
  const service=new FireflyService(configSchema.parse({apiEnabled:true,allowGeneration:true,minIntervalMs:0}),async()=>({
    call:async(name,args)=>{calls.push({name,args});return {content:[{type:'text',text:JSON.stringify({ok:true,outputs:[{url:'https://assets.adobecdn.com/test.png'}]})}]};},close:async()=>{}
  }));
  const server=createServer(service);const client=new Client({name:'offline-test',version:'1'});
  const [a,b]=InMemoryTransport.createLinkedPair();
  try {
    await server.connect(b);await client.connect(a);
    const listed=await client.listTools();assert.equal(listed.tools.length,6);
    const args={mode:'api',request_id:'sdk_test_001',prompt:'Synthetic',confirm_generation:true};
    const invalid=await client.callTool({name:'firefly_generate_image',arguments:{...args,path:'../../secret'}});
    assert.equal(invalid.isError,true);assert.equal(calls.length,0);
    const result=await client.callTool({name:'firefly_generate_image',arguments:args});
    assert.equal(JSON.parse(result.content[0].text).state,'COMPLETED');assert.equal(calls.length,1);
  } finally {await client.close();await server.close();await service.close();}
});
