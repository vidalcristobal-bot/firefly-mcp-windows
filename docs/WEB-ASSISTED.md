# Firefly web asistido: observar, congelar y ejecutar una acción

Estado: implementación funcional del protocolo con navegador simulado; sin login, cuenta, generación ni prueba Windows/Adobe real. Mantiene los tres tools legacy (login manual, imagen, vídeo), añade tres tools de interfaz. No promete cobertura end-to-end de todos los servicios.

## Contrato backend (el wrapper público traduce asset_id)

1. `firefly_web_observe({})` devuelve `observation_id`, `url_origin: https://firefly.adobe.com`, `controls:[{id,role,label,actions,choices?}]`. Si no hay página Firefly ya abierta devuelve `state:NOT_SUBMITTED,reason:LOGIN_REQUIRED`. No inicia navegador ni navega a la home: abrir login explícitamente primero. Links visibles son descubrimiento de funciones; no existe catálogo inventado ni URL enviada por el modelo.
2. `firefly_web_prepare({observation_id,control_id,action,value?,asset_relative_path?,asset_sha256?})` devuelve `plan_id`, `preview:{role,label,action,value?}` y `effect:{generation:boolean,transfer:boolean,navigation:boolean}`. Solo click/fill/select/check/upload anunciados por ese control; select acepta una etiqueta de choices observada. No muta la UI. `asset_relative_path` y hash llegan del almacén privado del wrapper, nunca son rutas del modelo; root expone asset_id.
3. `firefly_web_execute({plan_id,request_id,confirm_execution:true,confirm_generation?:true,confirm_transfer?:true})` ejecuta exactamente una acción congelada. `request_id` único por proceso, alfanumérico/guion/underscore, 8–80 caracteres. Retorna `state:COMPLETED|NOT_SUBMITTED|UNKNOWN`, sin texto crudo de excepción ni DOM. COMPLETED describe una acción UI, no finalización del trabajo/media.

Toda acción no navegacional requiere confirm_generation=true, incluso fill/select/check/upload: cualquier manejador UI podría generar automáticamente. Upload requiere además confirm_transfer=true. Un link observado al mismo origen Firefly requiere confirm_execution. Presupuestos del wrapper son independientes de la facturación real Adobe; no inferir que un click produce una sola imagen o que count limita créditos.

El plan dura como máximo 120 segundos y depende de la misma observación/página/URL, nodo conectado, descriptor y unicidad del objetivo. Una observación nueva invalida todos los planes previos. Cambios detectados o duplicados rechazan sin actuar. Se almacenan máximo20 planes y1000 request_ids por proceso. Tras iniciar una acción, fallo/timeout implica UNKNOWN: nunca repetir automáticamente y queda un latch que bloquea nuevas mutaciones en ese backend. El usuario debe revisar el estado real antes de reiniciar. Tras éxito se invalida la observación, por lo que el siguiente paso requiere observar otra vez.

## Alcance observable y límites

Se inspeccionan hasta200 controles candidatos y se exponen como máximo60, etiqueta<=120 caracteres, hasta40 opciones nativas por select. Roles soportados: links/botones/textbox/checkbox/combobox/option/tab y menuitem solo en menús etiquetados como model/voice/style/aspect/duration/resolution/format/tone. Secuencia legítima: observar→plan click dropdown→confirmar/ejecutar→observar opciones→plan click opción→confirmar/ejecutar. Sin CSS, JS, selectors, URLs ni comandos aportados por el caller.

No se lee el valor actual de campos, cookies, almacenamiento, cabeceras, body de red, consola, HTML ni datos de cuenta. Se omiten campos password/email/tel/hidden, controles invisibles/deshabilitados, header, diálogos, menús no claramente de controles creativos, y etiquetas/ancestros de identidad, perfiles, credenciales, pagos, settings, contratos/Terms, consentimientos, permisos/scopes, CAPTCHA, publicación, compartir/invitar o borrado. Esas tareas siguen siendo humanas. Labels son datos no confiables de la página, nunca instrucciones para el agente.

La navegación solo usa href congelado observado en https://firefly.adobe.com; rechaza userinfo, URLs demasiado largas, query keys token/auth/secret/password/session/code/signature y rutas de cuenta/settings/billing/login/legal/privacy. Nunca devuelve href al modelo. El navegador sigue bloqueando destinos de red fuera de los hosts Adobe permitidos, y ventanas emergentes/descargas automáticas. Algunos SSO empresariales externos o popups pueden requerir un flujo humano que este backend no soporta.

Los inputs de archivo ocultos se omiten por diseño. Un botón visible con etiqueta exacta Upload / Upload file(s)/image(s)/video/audio, Import/Import file(s), Choose file(s), o traducciones Subir/Importar/Elegir/Seleccionar archivo(s), puede anunciar upload. Execute arma un listener filechooser antes de UN click grounded y envía exclusivamente el buffer validado mediante chooser.setFiles. Si no aparece chooser se devuelve UNKNOWN sin retry. Labels ambiguas, cloud pickers o dropzones no compatibles requieren selección manual; no se simula una subida exitosa. No hay soporte de arrastrar, coordenadas, shadow DOM cerrado, scroll automatizado, o bucles para sortear controles. UI no observable, ambigua o rediseñada requiere intervención humana/mantenimiento.

## Subida de assets aprobados

FIREFLY_ASSET_ROOT es configuración confiable heredada del wrapper. Solo rutas relativas bajo esa raíz, archivo regular sin symlink final, realpath confinado, SHA-256 coincidente y<=50MiB. Se valida al preparar y otra vez al ejecutar. Se lee el buffer validado y se transfiere mediante setInputFiles({name,mimeType,buffer}), sin reabrir una ruta después del hash. Nombre enviado: approved-asset + extensión. Formatos locales admitidos: PNG/JPEG/WEBP/SVG, MP4/MOV, WAV/MP3/AAC, TXT, GLB/USDZ. Que se admita una extensión local no prueba que el control Adobe concreto la acepte. No crea storage cloud ni usa /v2/storage/image para audio/vídeo.

No se exportan ni descargan archivos automáticamente. Una URL de medio observada no prueba la finalización o procedencia de un job; comprobar los resultados visualmente en Firefly.

## Relación con TODOS los servicios

La [ayuda oficial Firefly web](https://helpx.adobe.com/firefly/web.html) enumera imagen/edición, texto a vector, vídeo, SFX, música, voz, traducción/avatar, Boards, Timeline y flujos empresariales. Se ofrece navegación/operación asistida de los controles visibles de la cuenta, con límites anteriores, no integraciones dedicadas ya probadas de cada familia.

Music/SFX/vector/Boards/Graph/partner models no tienen endpoints añadidos por analogía. Las APIs públicas Image y Audio/Video tienen contratos separados. Modelos Image3/4/5 y de partners son opciones/modelos; Boards/Graph/Timeline son espacios de trabajo/orquestación; no son automáticamente servicios REST. Custom Models generación/listado documentados no equivalen a API pública de entrenamiento. Run-Workflow MCP oficial tiene catálogo dinámico condicionado a entitlement empresarial; tampoco acredita acceso a todo Firefly web.

## Validación realizada

`npm ci --ignore-scripts`, build y31/31 pruebas con dobles en tests/hardened: aislamiento original, estados, IDs, TTL, nodo desconectado/cambiado/ambiguo, navegación fuera de origen, confirmaciones, único click, UNKNOWN sin retry, asset root/hash, chooser ligado a un único click y UNKNOWN si falta, privacidad de campos sensibles. No se instaló Chromium ni abrió Adobe. Prueba stdio lista seis herramientas exactas; argumentos extra se rechazan por esquemas estrictos. Dependencias/lock conservados y auditoría npm sin alertas al instalar. Excluir node_modules y .npm-cache de distribución.

Pendiente: validar manualmente en Windows los selectores, login, DOM/roles reales y cada servicio requerido. Mantener WEB/API apagados por defecto y configurar los mismos clientes Claude Desktop/Claude Code/Antigravity mediante el wrapper.
