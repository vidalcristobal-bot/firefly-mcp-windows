import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { FileHandle } from 'node:fs/promises';
import { mkdir, open, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, verifyUpstream } from './integrity.js';
import type { Mode } from './config.js';
export interface Upstream {
  call(name: string, args: Record<string, unknown>, timeoutMs: number): Promise<unknown>;
  close(): Promise<void>;
}
export type UpstreamFactory = (mode: Mode) => Promise<Upstream>;
export const UPSTREAM_ALLOWLIST = {
  api: ['firefly_generate_image', 'firefly_generate_video', 'firefly_get_job_status'],
  web: ['firefly_generate', 'firefly_generate_video', 'firefly_open_login', 'firefly_web_observe', 'firefly_web_prepare', 'firefly_web_execute']
} as const;
export async function connectUpstream(mode: Mode, env: NodeJS.ProcessEnv = process.env): Promise<Upstream> {
  const entry = await verifyUpstream(mode);
  if (mode === 'api' && (!env.FIREFLY_SERVICES_CLIENT_ID || !env.FIREFLY_SERVICES_CLIENT_SECRET)) throw new Error('API_CREDENTIALS_MISSING');
  const userDir = path.join(process.platform === 'win32' ? (env.LOCALAPPDATA || path.join(homedir(), 'AppData', 'Local')) : path.join(homedir(), '.local', 'share'), 'FireflyMCP');
  await mkdir(userDir, { recursive: true, mode: 0o700 });
  const lockPath = path.join(userDir, `${mode}.lock`);
  let lock: FileHandle;
  try { lock = await open(lockPath, 'wx', 0o600); } catch { throw new Error('MODE_IN_USE_OR_STALE_LOCK'); }
  await lock.writeFile(String(process.pid));
  const childEnv: Record<string, string> = { LOG_LEVEL: 'silent', NODE_OPTIONS: '', NODE_PATH: '' };
  let args = [entry];
  if (mode === 'api') {
    childEnv.FIREFLY_SERVICES_CLIENT_ID = env.FIREFLY_SERVICES_CLIENT_ID!;
    childEnv.FIREFLY_SERVICES_CLIENT_SECRET = env.FIREFLY_SERVICES_CLIENT_SECRET!;
    if (env.FIREFLY_SERVICES_SCOPES) childEnv.FIREFLY_SERVICES_SCOPES = env.FIREFLY_SERVICES_SCOPES;
    childEnv.FIREFLY_APPLY_NETWORK_GUARD = 'true';
    args = ['--import', pathToFileURL(path.join(ROOT, 'dist', 'api-network-guard.js')).href, entry];
  } else {
    Object.assign(childEnv, {
      FIREFLY_MCP_DATA_DIR: path.join(userDir, 'web'),
      FIREFLY_PROFILE_DIR: path.join(userDir, 'web', 'profile'),
      FIREFLY_DOWNLOADS_DIR: path.join(userDir, 'web', 'downloads'),
      FIREFLY_USE_PERSISTENT_PROFILE: 'false', FIREFLY_HEADLESS: 'false',
      FIREFLY_LOG_LEVEL: 'silent', FIREFLY_GENERATION_TIMEOUT_MS: '150000',
      FIREFLY_OPERATION_TIMEOUT_MS: '30000', FIREFLY_NAVIGATION_TIMEOUT_MS: '30000',
      FIREFLY_ASSET_ROOT: env.FIREFLY_ASSET_ROOT || path.join(userDir,'assets'), FIREFLY_MAX_DOWNLOADS: '4', PLAYWRIGHT_BROWSERS_PATH: path.join(userDir, 'browsers')
    });
  }
  const transport = new StdioClientTransport({ command: process.execPath, args,
    cwd: path.dirname(path.dirname(entry)), env: childEnv, stderr: 'ignore', maxBufferSize: 1048576 });
  const client = new Client({ name: 'firefly-guarded-upstream', version: '0.1.0' });
  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    await client.close().catch(() => {});
    await transport.close().catch(() => {});
    await lock.close().catch(() => {});
    await unlink(lockPath).catch(() => {});
  }
  try {
    await client.connect(transport, { timeout: 10000 });
    const listed = await client.listTools({}, { timeout: 10000 });
    for (const name of UPSTREAM_ALLOWLIST[mode]) {
      if (!listed.tools.some(tool => tool.name === name)) throw new Error('UPSTREAM_CONTRACT_MISMATCH');
    }
    return {
      async call(name, callArgs, timeoutMs) {
        if (!(UPSTREAM_ALLOWLIST[mode] as readonly string[]).includes(name)) throw new Error('TOOL_NOT_ALLOWED');
        return client.callTool({ name, arguments: callArgs }, undefined, { timeout: timeoutMs, maxTotalTimeout: timeoutMs });
      }, close
    };
  } catch { await close(); throw new Error('UPSTREAM_CONNECTION_FAILED'); }
}
