import { createHash } from 'node:crypto';
import { readFile, lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Mode } from './config.js';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
type Manifest = { files: Record<string, string> };
async function verify(root: string, manifestPath: string) {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as Manifest;
  if (!manifest.files || Object.keys(manifest.files).length === 0) throw new Error('UPSTREAM_NOT_PREPARED');
  const base = await realpath(root);
  for (const [relative, expected] of Object.entries(manifest.files)) {
    if (path.isAbsolute(relative) || relative.includes('..') || relative.includes('\\')) throw new Error('INTEGRITY_FAILED');
    const file = path.join(root, relative);
    const resolved = await realpath(file);
    const rel = path.relative(base, resolved);
    if (rel.startsWith('..') || path.isAbsolute(rel) || (await lstat(file)).isSymbolicLink()) throw new Error('INTEGRITY_FAILED');
    const data = await readFile(file);
    if (createHash('sha256').update(data).digest('hex') !== expected) throw new Error('INTEGRITY_FAILED');
  }
}
export async function verifyUpstream(mode: Mode): Promise<string> {
  const dir = path.join(ROOT, 'review', mode);
  try {
    await verify(dir, path.join(ROOT, 'review', `${mode}-source-manifest.json`));
    await verify(dir, path.join(dir, 'build-manifest.json'));
    return path.join(dir, 'dist', 'server.js');
  } catch { throw new Error('UPSTREAM_NOT_PREPARED_OR_INTEGRITY_FAILED'); }
}
