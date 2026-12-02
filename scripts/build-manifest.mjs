import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const mode=process.argv[2];
if(!['api','web'].includes(mode)) throw new Error('Modo inválido');
const dir=path.join(root,'review',mode);
const source=JSON.parse(await fs.readFile(path.join(root,'review',`${mode}-source-manifest.json`),'utf8'));
for(const [relative,expected] of Object.entries(source.files)) {
  if(path.isAbsolute(relative)||relative.includes('..')||relative.includes('\\')) throw new Error('Manifest inválido');
  const actual=crypto.createHash('sha256').update(await fs.readFile(path.join(dir,relative))).digest('hex');
  if(actual!==expected) throw new Error('Fuente distinta de revisión; no se sella el build');
}
async function walk(relative) {
  const result={};
  for(const entry of await fs.readdir(path.join(dir,relative),{withFileTypes:true})) {
    if(entry.isSymbolicLink()) throw new Error('Symlink no permitido');
    const rel=path.posix.join(relative,entry.name);
    if(entry.isDirectory()) Object.assign(result,await walk(rel));
    else result[rel]=crypto.createHash('sha256').update(await fs.readFile(path.join(dir,rel))).digest('hex');
  }
  return result;
}
const files=await walk('dist');
if(!files['dist/server.js']) throw new Error('Falta entrypoint');
await fs.writeFile(path.join(dir,'build-manifest.json'),JSON.stringify({files},null,2)+'\n');
console.log(`Build ${mode} sellado; no se inició ningún servicio.`);
