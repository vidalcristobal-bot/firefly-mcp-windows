# Distribución y repositorio público v0.2

Incluir raíz: README.md, LICENSE, THIRD_PARTY_NOTICES.md, package.json, package-lock.json, tsconfig.json, INSTALAR-WINDOWS.cmd, INSTALAR-WINDOWS.ps1, CONFIGURAR-WINDOWS.cmd y .gitignore.

Incluir completas: src/, dist/, test/, scripts/, config/examples/, docs/, specs/ y .github/ (CI es propiedad/coordinación del publicador).

Incluir `review/web-source-manifest.json`; dentro de `review/web/`, solo:

- Archivos enumerados en `web-source-manifest.json` (package/lock/tsconfig/LICENSE/src usados).
- `build-manifest.json` y todos sus archivos dist enumerados.
- `tests/hardened/` completo y `vitest.config.ts` para CI reproducible.

No existe runtime `review/api` en v0.2; el motor API está en src/api y se construye con el paquete raíz. No incluir wrappers API de v0.1 ni repositorios legacy completos.

Excluir: node_modules, .git, .npm-cache*, .env*, logs, zips anidados, config/generated de usuarios, perfiles, downloads, cookies, storage dumps, capturas, binarios Chromium y archivos personales. Las dependencias se obtienen con npm ci --ignore-scripts desde los lockfiles.

Los manifests de fuentes no deben regenerarse después de cambios sin revisión. El instalador Windows verifica fuentes WEB antes de instalar/compilar y sella dist resultante. El catálogo valida specs/erratas contra specs/manifest.json al arrancar, sin consultar Internet. ZIP y repositorio deben conservar licencias y hashes.
