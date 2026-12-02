import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export function configFor(client, root, nodePath) {
  if (!['desktop','code','antigravity'].includes(client)) throw new Error('Cliente inválido');
  if (!path.win32.isAbsolute(root) || !path.win32.isAbsolute(nodePath) || /[\r\n\0]/.test(root+nodePath)) throw new Error('Use rutas absolutas Windows');
  const spec = { command:nodePath, args:[path.win32.join(root,'dist','server.js')], env:{
    FIREFLY_API_ENABLED:'false', FIREFLY_IMAGE_ENABLED:'false', FIREFLY_AUDIO_VIDEO_ENABLED:'false', FIREFLY_WEB_ENABLED:'false', FIREFLY_ALLOW_GENERATION:'false', FIREFLY_MAX_GENERATIONS:'3', FIREFLY_MAX_WEB_ACTIONS:'30'
  }};
  if(client === 'antigravity') Object.assign(spec, {disabled:false});
  return {mcpServers:{'firefly-local':spec}};
}
async function main() {
  const args = process.argv.slice(2);
  if(args.includes('--help')) { console.log('node scripts/configure.mjs --client all|desktop|code|antigravity --root C:\\Tools\\firefly-mcp --node "C:\\Program Files\\nodejs\\node.exe" --output config/generated\nGenera fragmentos JSON; no modifica ningún cliente ni incluye credenciales. No sobrescribe.'); return; }
  const options={client:'all',root:process.platform==='win32'?path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'):'C:\\Tools\\firefly-mcp',node:process.platform==='win32'?process.execPath:'C:\\Program Files\\nodejs\\node.exe',output:path.resolve('config','generated')};
  for(let i=0;i<args.length;i+=2) {
    const key=args[i]?.replace(/^--/,''); const value=args[i+1];
    if(!key || !(key in options) || !value) throw new Error('Argumento inválido. Use --help.');
    options[key]=value;
  }
  const clients=options.client==='all'?['desktop','code','antigravity']:[options.client];
  const specs=clients.map(client=>[client,configFor(client,options.root,options.node)]);
  await fs.mkdir(options.output,{recursive:true});
  for(const [client,spec] of specs) {
    const dest=path.resolve(options.output,`firefly-${client}.json`);
    await fs.writeFile(dest,JSON.stringify(spec,null,2)+'\n',{flag:'wx',mode:0o600});
    console.log(`Creado: ${dest}`);
  }
  console.log('Copie solo la entrada firefly-local dentro de mcpServers del cliente. Los dos modos siguen desactivados.');
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(()=>{console.error('No se generó todo: argumentos inválidos o archivo ya existente. Elija otra carpeta; no se reemplazaron archivos existentes.');process.exitCode=1;});
