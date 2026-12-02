# Firefly Audio/Video: contratos públicos fijados

Fuente oficial: AdobeDocs/ffs-audio-video-API, commit `5cb1fac3ef383dff8c43f239b49b7e350577c797` (cambio de especificación del 1 de diciembre de 2026). El JSON original en `specs/audio-video-api.json` conserva exactamente los bytes recibidos, SHA-256 `084afcfca6a2fc222d4170165fc91bdcd3dcec8424e39074e5eb55eeac9e1dd2`.

OpenAPI: https://raw.githubusercontent.com/AdobeDocs/ffs-audio-video-API/5cb1fac3ef383dff8c43f239b49b7e350577c797/static/openapi/audio-video-api.json

Licencia: Apache License 2.0, https://github.com/AdobeDocs/ffs-audio-video-API/blob/5cb1fac3ef383dff8c43f239b49b7e350577c797/LICENSE . Atribución: AdobeDocs / Adobe, Firefly Services Audio and Video API. Conservar licencia upstream y avisos de copyright al redistribuir. No se afirma respaldo ni certificación Adobe. El propietario del paquete conserva sus licencias completas en su distribución; este documento no reemplaza LICENSE.

## Autenticación y almacenamiento

Todas las operaciones usan `https://audio-video-api.adobe.io`, `Authorization: Bearer <IMS S2S token>` y `x-api-key: <client ID>`. Obtener token mediante POST `https://ims-na1.adobelogin.com/ims/token/v3`, `application/x-www-form-urlencoded`, `grant_type=client_credentials`, client_id/client_secret y scope `openid,AdobeID,firefly_api,ff_apis`. Token de 24 h; Adobe recomienda renovar cada 23 h. El proyecto necesita entitlement Audio/Video y, para TLS, otra API Firefly añadida al mismo proyecto. Tener Creative Cloud personal no acredita ese acceso.

Auth: https://developer.adobe.com/audio-video-firefly-services/getting-started/

No hay endpoint de upload en esta especificación. Audio, vídeo, MOGRT/AEP, fuentes y transcripciones remotas requieren URL de almacenamiento firmada suministrada por el usuario. Nunca enviar MP3/MP4 a `/v2/storage/image`. TTS admite texto inline sin storage. El wrapper puede hacer PUT de un asset autorizado a una URL firmada aportada explícitamente; eso no crea almacenamiento ni credenciales cloud.

Dominios de almacenamiento documentados: amazonaws.com, windows.net, dropboxusercontent.com, frame.io, cloudfront.net, drive.google.com, adobe.io. No implica permiso para acceder a cualquier asset del usuario ni para hacer fetch arbitrario.
https://developer.adobe.com/audio-video-firefly-services/getting-started/storage-solutions/

## Las 15 operaciones documentadas

| operation_id | Método y ruta | Entrada / función |
| --- | --- | --- |
| voices | GET /v1/voices | Catálogo: obtener voiceId real |
| generate-speech | POST /v1/generate-speech | script{text o source.url,mediaType:text/plain,localeCode},voiceId,output{mediaType:audio/wav} |
| status | GET /v1/status/{jobId} | Estado del job propio |
| template-describe | POST /v1/templates/describe | source.url; type mogrt (default) o aep; compName para AEP |
| get-presets | GET /v1/presets | Presets de render |
| template-render | POST /v1/templates/render | source.url y variations[].variables[]; assets/fonts/presets/outputs y layerOperations opcionales |
| cancel-render-job | PUT /v1/cancel/{jobId} | Cancelar job de render; no es GET ni DELETE |
| list-render-jobs | GET /v1/templates/render-jobs | filter, limit 1..100 (default20), cursor; no /v1/jobs |
| generate-reframed-video | POST /v1/reframe | video{source.url,mediaType},outputConfig{aspectRatios}; overlays/sceneEditDetection opcionales |
| transcribe | POST /v1/transcribe | audio o video con source.url/mediaType; targetLocaleCodes y captions{targetFormats:[SRT]} opcionales |
| dub | POST /v1/dub | audio o video; targetLocaleCodes o transcripts[].source.url; lipSync boolean para vídeo |
| avatars | GET /v1/avatars | Catálogo: obtener avatarId real |
| generate-reframed-video-v2 | POST /v2/reframe | video.source.url, output.renditions; analysis/composition/layout/sidecarOptions documentados |
| job-result-v2 | GET /v2/status/{jobId} | Estado y resultados Reframe v2 |
| generate-avatar | POST /v1/generate-avatar | script+voiceId+avatarId+output, o audio{source.url,mediaType:audio/wav,localeCode}+avatarId+output |

Cuerpos POST: application/json. Respuestas async incluyen jobId/statusUrl; las rutas de estado pueden devolver estados not_started/running/failed/succeeded/partially_succeeded según familia. DGR describe/render son async; no asumir documento final en el POST. Cancelación es best effort; no repetir automáticamente POST ni PUT tras timeout. Estado/render-jobs son consultas separadas. No reutilizar URLs arbitrarias del caller como endpoints de polling; construir/restringir host y job propio.

DGR render soporta MOGRT y AEP zip + compName. Los controles proceden de describe; variableId/voiceId/avatarId de fixtures son sintéticos, no válidos para producción hasta consultar los catálogos/plantilla reales. Las URLs fixture pertenecen a un bucket de nombre sintético y no contienen firmas ni credenciales. Solo se usan con mocks; nunca hacer HTTP real con ellas.

## Límites y formatos

Los detalles completos están en https://developer.adobe.com/audio-video-firefly-services/getting-started/usage/ . TTS: hasta 20.000 caracteres, texto plano o TXT remoto; WAV de salida; voices 50/min, speech10/min. Reframe: hasta30min/10GB, MP4/MOV entrada, MP4 salida; overlays PNG/GIF, /reframe2peticiones/min. TLS: hasta30min/2GiB; vídeo MP4/MOV, audio MP3/WAV/AAC; lip-sync puede tardar mucho más que la duración de entrada. No usar timeout de submission como diagnóstico de no consumo. Límites de organización, Retry-After y acceso contractual pueden restringir más.

El OpenAPI enumera audio/mp3,audio/wav,audio/mpeg,audio/x-m4a,audio/aac; vídeo video/mp4,video/mov,video/quicktime,video/x-msvideo,video/x-matroska. La guía de usage más conservadora no promete todos esos contenedores: fixtures usan WAV y MP4. Output avatar video/mp4. Reframe sidecar/OTIO requiere flujo y editor compatibles; no se presenta como edición interactiva desktop.

## Erratas y validación

`audio-video-errata.json` NO modifica la fuente original: cada parche verifica el valor esperado antes de aplicarse en memoria.

1. AudioInput.required y VideoInput.required nombran `url` inexistente en el nivel superior; los properties y ejemplos oficiales usan `source.url`. Se reemplaza required por source+mediaType.
2. TextSource declara type string pero properties.text y los ejemplos oficiales usan objeto script.text. Se vuelve objeto y se exige text.
3. URLSource carece de required source: al corregir TextSource ambas ramas oneOf coinciden. Se exige source para preservar la distinción de texto inline frente a URL que muestran los dos ejemplos oficiales.

OutputFormatV2 exige sidecar aunque ejemplos omiten ese campo. No se debilita: fixture usa media mp4 y sidecar otio. Formatos no estándar: timecode, HH:MM:SS:FRAME_NUMBER, numerator:denominator; deben validarse explícitamente, no tratarse como permiso para strings arbitrarios.

Validación ejecutada con AJV8/ajv-formats ya presentes en el proyecto, sin instalar paquetes: 15/15 operationIds presentes; los ocho cuerpos JSON validan contra la especificación con las cuatro erratas expected-guard y formatos registrados. GET/PUT sin cuerpo, parámetros sintéticos. Sin llamadas Adobe, login, uploads, generación ni consumo real.

## Cobertura que NO proporciona esta familia

El catálogo AV público no incluye música, SFX, Enhance Speech, texto a vector, modelos de partners, vídeo upscale/edit, Boards, Graph, Custom Models training ni Firefly Design/Assistant. Son superficies de producto web o de otros servicios. No inventar endpoints de AV por analogía. La automatización web asistida observa el catálogo visible del usuario; no demuestra que todas esas funciones estén habilitadas ni probadas.

SDK oficial Node enlazado por Adobe: Firefly-Services/firefly-services-sdk-js, con módulos common/Firefly/Photoshop/Lightroom. No se encontró módulo AV en ese árbol. Para estas 15 operaciones el contrato de referencia es el OpenAPI/REST oficial, no el wrapper Focus de nueve tools Firefly.
