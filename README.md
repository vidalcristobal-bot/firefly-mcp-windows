# Firefly MCP para Windows — v0.2

MCP local para **Claude Desktop, Claude Code y Google Antigravity**, con cuentas y perfiles individuales. Incluye las **29 operaciones** de las especificaciones públicas oficiales de Firefly Image y AudioVideo fijadas en `specs/`, y un modo **web asistido por controles observados** para usar funciones disponibles en cada cuenta.

Esto amplía v0.1 más allá de imagen/video. No significa que se haya probado cada función del producto: no usamos cuenta Adobe, inicio de sesión ni créditos durante la construcción. La interfaz web puede cambiar y algunos controles/canvas pueden requerir intervención manual. La [matriz de cobertura](docs/COVERAGE.md) distingue contratos implementados de automatización web condicionada a la UI observada.

## Tres pasos para el equipo

1. Instala **Node.js 24 LTS** desde [nodejs.org](https://nodejs.org/) y extrae el paquete en `C:\Tools\firefly-mcp`.
2. Ejecuta `INSTALAR-WINDOWS.cmd`: instala dependencias fijadas y compila el motor API y el backend web. No abre Adobe, no instala cuentas, no genera ni consume. No cambia políticas de PowerShell; si tu organización bloquea scripts, consulta a su administrador.
3. Ejecuta `CONFIGURAR-WINDOWS.cmd`. Copia **solo la entrada `firefly-local`** de los fragmentos en `config\generated` al objeto `mcpServers` del cliente. Conserva las otras entradas. Reinicia el cliente y pide `firefly_status`, `firefly_capabilities` y `firefly_list_operations`.

| Cliente | Configuración |
|---|---|
| Claude Desktop | `%APPDATA%\Claude\claude_desktop_config.json` |
| Claude Code | `.mcp.json` del proyecto; acepta su aprobación del servidor. Para otros scopes, [documentación oficial](https://code.claude.com/docs/en/mcp). |
| Google Antigravity | Editor MCP; global `%USERPROFILE%\.gemini\config\mcp_config.json` o `.agents\mcp_config.json` del workspace, según [documentación oficial](https://antigravity.google/docs/mcp). |

El configurador no modifica clientes ni sobrescribe archivos existentes. `node scripts\configure.mjs --help` permite otra carpeta de salida. Todos los flags de API, familias y WEB parten en **false**. El cliente puede arrancar stdio al cargar su config; ningún backend, navegador u OAuth se inicia por consultar estado/catálogos. No hay servicios Windows, tareas programadas ni autostart del sistema.

## Activación API: cada organización usa sus credenciales

Necesitas Firefly Services habilitado y credenciales **OAuth Server-to-Server** propias de Adobe Developer Console. Tener una suscripción web no garantiza permisos API. No compartas cuentas ni secretos.

El proceso del cliente debe heredar `FIREFLY_SERVICES_CLIENT_ID` y `FIREFLY_SERVICES_CLIENT_SECRET` mediante el gestor de secretos/launcher de tu organización. No los pongas en JSON compartidos, repositorios, chats o ZIP. Una GUI ya abierta no hereda cambios del entorno: ciérrala y lánzala desde el entorno configurado.

En el fragmento del cliente habilita `FIREFLY_API_ENABLED="true"` y únicamente las familias necesarias: `FIREFLY_IMAGE_ENABLED="true"`, `FIREFLY_AUDIO_VIDEO_ENABLED="true"`. Para procesamiento/generación, `FIREFLY_ALLOW_GENERATION="true"`. Reinicia el cliente. Scopes predeterminados: `openid,AdobeID,firefly_api,ff_apis`; ajustes explícitos por organización en `FIREFLY_IMAGE_SCOPES` / `FIREFLY_AUDIO_VIDEO_SCOPES`. Un token individual opcional para listar modelos personalizados se configura exclusivamente mediante `FIREFLY_USER_TOKEN`; no hay tool que solicite o publique tokens.

Flujo:

1. `firefly_list_operations` y `firefly_describe_operation` muestran IDs y schemas completos.
2. `firefly_prepare_operation` valida parámetros, cuerpo y archivos; produce un plan inmutable, hash y vista previa **sin red**.
3. Después de revisar la petición, `firefly_execute_plan` requiere `confirm_execution:true` y, según corresponda, `confirm_generation`, `confirm_transfer` o `confirm_cancel`.

Ejemplo de preparación local sin consumo:

```json
{"operation_id":"image.generateImagesV3Async","input":{"content_type":"application/json","body":{"prompt":"Descripción aprobada de la pieza"}}}
```

La ejecución puede consumir créditos; no hay “dry run” que genere. El plan caduca a los cinco minutos y solo puede usarse una vez. Para trabajos asíncronos, consulta una operación de estado de la misma familia con el `jobId`/enlace devuelto. Cancelar requiere confirmación y no garantiza reembolso ni que el trabajo no haya terminado. Los atajos `firefly_generate_image/video` de v0.1 ahora son **solo WEB**; la API usa los planes v0.2.

## Archivos, transferencias y descargas

Crea `%LOCALAPPDATA%\FireflyMCP\assets` y coloca allí los archivos que autorizas usar. `FIREFLY_ASSET_ROOT` permite otra carpeta privada absoluta configurada por el operador. `firefly_register_asset` recibe una ruta **relativa** y devuelve un ID, tipo, tamaño y SHA256; no sube nada. El contenido se revalida antes de usarlo; no acepta escape de carpeta, symlinks de archivos ni tipos arbitrarios. Límite local: 64 MiB por archivo, y 15 MB para upload Adobe de imágenes. Multipart admite hasta ocho archivos y 64 MiB totales.

En campos OpenAPI `format:binary`, usa el `asset_id`, no una ruta. `/v2/storage/image` acepta imágenes; **no** audio/video. Para audio, video, AEP/MOGRT, fuentes y otros medios, Adobe requiere una URL de almacenamiento permitida. Puedes usar una URL GET firmada propia; o preparar un PUT firmado S3/Azure/GCS con `firefly_prepare_signed_upload`, ejecutarlo con confirmación de transferencia y después proporcionar una URL GET autorizada por separado. El MCP no crea almacenamiento ni cuentas. Si la firma impone Content-Type debe coincidir con el MIME del archivo.

Los cuerpos JSON con URLs de medios también exigen `confirm_transfer:true`. Solo se admiten dominios de almacenamiento permitidos; no hay redirects automáticos. Las respuestas pueden contener enlaces firmados: **son privados y expiran**, no deben copiarse a logs ni repositorios.

`firefly_prepare_download` acepta solo un `artifact_id` emitido desde una respuesta Adobe, un nombre acotado y confirmación. Guarda bajo `assets\downloads`, hasta 64 MiB, sin sobrescribir. No descarga desde URL arbitraria del caller.

## Activación WEB y funciones sin API pública

Prepara Chromium explícitamente, sin abrirlo:

```powershell
cd C:\Tools\firefly-mcp
.\INSTALAR-WINDOWS.ps1 -Prepare web -InstallBrowser
```

Habilita `FIREFLY_WEB_ENABLED="true"`, reinicia y llama `firefly_open_web_login` con `confirm_open_browser:true`. Completa Adobe/MFA manualmente. Usa `%LOCALAPPDATA%\FireflyMCP\web\profile`, separado de Chrome personal. No exporta cookies, storage, cuenta ni capturas. Chromium queda en `%LOCALAPPDATA%\FireflyMCP\browsers`.

Para trabajar: `firefly_web_observe` devuelve IDs de controles visibles; `firefly_web_prepare` prepara **una acción** sobre un ID observado; tras revisión, `firefly_web_execute` actúa una sola vez. No acepta URLs, CSS ni JavaScript del caller. Los IDs/planes caducan y se revalidan antes de actuar. Las cargas usan `asset_id` del root privado. Escrituras que puedan activar procesamiento exigen `FIREFLY_ALLOW_GENERATION=true` y confirmación de generación; cargas exigen además transferencia.

Este mecanismo sirve para explorar/operar funciones visibles como música, efectos de sonido, texto a vector, edición y otros controles accesibles, sin inventar una API pública. **No equivale a flujos dedicados probados** para todas ellas. Controles ausentes/ambiguos, canvas de Boards/Graph, arrastrar nodos, SSO externo o diálogos sensibles pueden requerir acción manual. Compras, credenciales, pagos y ajustes sensibles no se automatizan. Ver [WEB-ASSISTED.md](docs/WEB-ASSISTED.md).

## Límites y recuperación

API: una petición operativa a la vez, mínimo diez segundos entre ejecuciones, 3 solicitudes de procesamiento por proceso (`FIREFLY_MAX_GENERATIONS`, 1–100), hasta 100 requests/planes. WEB asistido: hasta 30 acciones (`FIREFLY_MAX_WEB_ACTIONS`, 1–200), con confirmaciones conservadoras porque un fill/upload puede activar procesamiento. Los atajos web de generación conservan su presupuesto de 3. **No son cuotas de créditos Adobe ni límites diarios globales**. Cada cliente inicia un proceso; el lock web por usuario evita compartir el perfil simultáneamente.

`UNKNOWN` significa que podría haberse aceptado/cobrado una operación. Se bloquean nuevas escrituras en ese flujo; revisa Adobe manualmente antes de reiniciar. No hay retries automáticos. Reiniciar borra contadores/planes locales y no cancela trabajos remotos. Una confirmación booleana del modelo no sustituye tu consentimiento: conserva las aprobaciones de herramientas del cliente.

Si un lock web quedó obsoleto, cierra clientes y navegador, verifica que su PID ya no exista y elimina solo `%LOCALAPPDATA%\FireflyMCP\web.lock`. No borres locks activos. Para desactivar, vuelve los flags a false y reinicia. Para retirar, elimina únicamente `firefly-local` del cliente; luego la carpeta del programa y, si corresponde, el perfil privado.

## Validación y alcance de las pruebas

`npm test` valida schemas/contratos de las 29 operaciones con HTTP/OAuth simulados; `npm run smoke` prueba SDK MCP real con modos apagados; `npm run test:web` usa dobles de navegador. Ninguna prueba genera ni inicia sesión. Construido localmente en macOS/Node24. La CI incluye Windows y Ubuntu, pero su resultado debe comprobarse en cada publicación; no presupone funcionamiento real de las cuentas Adobe.

No se promete cubrir todos los servicios de Creative Cloud ni todas las UI presentes/futuras de Firefly. El [MCP oficial Adobe run-workflow](https://github.com/adobe/skills/tree/main/plugins/creative-cloud/run-workflow) es otra vía con OAuth/entitlements propios; su endpoint documentado es `https://run-workflow.adobe.io/mcp`. No se configura automáticamente ni sus capacidades se atribuyen a este servidor.

Licencia del proyecto: Apache-2.0; avisos y licencias de specs/backend en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Actualizar specs, erratas, dependencias o selectores requiere nueva revisión y hashes; no se descarga `latest` al iniciar.
