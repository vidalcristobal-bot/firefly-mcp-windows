import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const mode=process.argv[2];
if(!['api','web'].includes(mode))throw Error('Modo inválido');
const dir=path.join(root,'review',mode);
const manifest=JSON.parse(await fs.readFile(path.join(root,'review',`${mode}-source-manifest.json`),'utf8'));
for(const [name,hash] of Object.entries(manifest.files)){
  if(path.isAbsolute(name)||name.includes('..')||name.includes('\\'))throw Error('Manifest inválido');
  const file=path.join(dir,name);
  if((await fs.lstat(file)).isSymbolicLink())throw Error('Symlink no permitido');
  if(crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex')!==hash)throw Error('Integridad de fuente falló');
}
console.log(`Fuente ${mode} verificada.`);
