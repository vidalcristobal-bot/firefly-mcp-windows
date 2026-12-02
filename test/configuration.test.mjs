import test from 'node:test';
import assert from 'node:assert/strict';
import { configFor } from '../scripts/configure.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
test('three client configurations use absolute node and entrypoint, disabled modes, no secrets',()=>{
  for(const client of ['desktop','code','antigravity']) {
    const config=configFor(client,'C:\\Tools\\Firefly MCP','C:\\Program Files\\nodejs\\node.exe');const spec=config.mcpServers['firefly-local'];
    assert.equal(spec.command,'C:\\Program Files\\nodejs\\node.exe');assert.equal(spec.args.length,1);assert.equal(spec.env.FIREFLY_API_ENABLED,'false');assert.equal(spec.env.FIREFLY_WEB_ENABLED,'false');
    assert.ok(!JSON.stringify(config).includes('CLIENT_SECRET'));JSON.parse(JSON.stringify(config));
  }
  assert.throws(()=>configFor('desktop','relative','node'));
});
test('configurator creates snippets and refuses overwrite',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'firefly-config-test-'));
  try {
    const args=['scripts/configure.mjs','--client','all','--output',dir];
    assert.equal(spawnSync(process.execPath,args,{encoding:'utf8'}).status,0);
    const file=path.join(dir,'firefly-code.json');const before=await fs.readFile(file,'utf8');
    assert.equal(spawnSync(process.execPath,args,{encoding:'utf8'}).status,1);
    assert.equal(await fs.readFile(file,'utf8'),before);
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});
