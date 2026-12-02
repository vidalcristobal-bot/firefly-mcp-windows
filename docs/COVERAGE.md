# Matriz de cobertura v0.2

Implementación API: **29 operaciones de las dos OpenAPI oficiales fijadas**. Cada una se valida, prepara y ejecuta mediante el motor HTTP real; las pruebas usan mocks, no Adobe. Requieren permisos/entitlements de la cuenta.

| Operación | Contrato HTTP | Efecto para confirmación |
|---|---|---|
| `image.generateImagesV3Async` | POST `/v3/images/generate-async` | generate |
| `image.firefly_image_v5_generate_async_v4` | POST `/v4/images/generate-async` | generate |
| `image.generateSimilarImagesV3Async` | POST `/v3/images/generate-similar-async` | generate |
| `image.expandImagesV3Async` | POST `/v3/images/expand-async` | generate |
| `image.fillImagesV3Async` | POST `/v3/images/fill-async` | generate |
| `image.generateObjectCompositeV3Async` | POST `/v3/images/generate-object-composite-async` | generate |
| `image.preciseComposite` | POST `/v3/images/precise-composite` | generate |
| `image.adaptiveComposite` | POST `/v3/images/adaptive-composite` | generate |
| `image.preciseUpsamplerV3Async` | POST `/v3/images/upscale` | generate |
| `image.generateVideoV3` | POST `/v3/videos/generate` | generate |
| `image.getCustomModels` | GET `/v3/custom-models` | read |
| `image.storageImageV2` | POST `/v2/storage/image` | upload |
| `image.jobResultV3` | GET `/v3/status/{jobId}` | read |
| `image.cancelJobV4` | PUT `/v3/cancel/{jobId}` | cancel |
| `audio_video.voices` | GET `/v1/voices` | read |
| `audio_video.generate-speech` | POST `/v1/generate-speech` | generate |
| `audio_video.status` | GET `/v1/status/{jobId}` | read |
| `audio_video.template-describe` | POST `/v1/templates/describe` | generate |
| `audio_video.get-presets` | GET `/v1/presets` | read |
| `audio_video.template-render` | POST `/v1/templates/render` | generate |
| `audio_video.cancel-render-job` | PUT `/v1/cancel/{jobId}` | cancel |
| `audio_video.list-render-jobs` | GET `/v1/templates/render-jobs` | read |
| `audio_video.generate-reframed-video` | POST `/v1/reframe` | generate |
| `audio_video.transcribe` | POST `/v1/transcribe` | generate |
| `audio_video.dub` | POST `/v1/dub` | generate |
| `audio_video.avatars` | GET `/v1/avatars` | read |
| `audio_video.generate-reframed-video-v2` | POST `/v2/reframe` | generate |
| `audio_video.job-result-v2` | GET `/v2/status/{jobId}` | read |
| `audio_video.generate-avatar` | POST `/v1/generate-avatar` | generate |

## Funciones y vías

| Función | Vía implementada | Límite verificado |
|---|---|---|
| Generar/editar imágenes, variaciones, fill, expand, composiciones, upscale | API Image; parámetros completos del schema, referencias y multipart | Sin prueba de outputs con cuenta real |
| Instruct edit y pedidos como quitar fondo | Image5 con prompt/referencias o UI observada | No se inventa un endpoint dedicado remove-background |
| Modelos personalizados | API lista/usa IDs y versiones admitidas | No API de entrenamiento incluida en esas specs |
| Texto a video | API Video y atajo WEB | Acceso/coste depende de cuenta/modelo |
| Voz/TTS, transcripción, traducción/doblaje/lip sync, avatar | API AudioVideo con schemas completos | Scopes/entitlements y URLs de medios requeridos |
| Reencuadre, AEP/MOGRT y presets | API AudioVideo | Plantillas/medios en almacenamiento permitido |
| Música, SFX, texto a vector, otras funciones de Firefly web | WEB asistida: observar controles → preparar una acción → ejecutar con confirmación | No API pública en estas specs; no flujo dedicado probado |
| Boards, Graph, canvas y funciones de cuenta | WEB sobre controles visibles/compatibles; interacción manual donde falten | No arrastrar/conectar nodos de canvas ni promesa de automatización total |
| Servicios oficiales disponibles vía run-workflow | Conector Adobe independiente, referencia documental | OAuth/entitlements propios; no es backend local ni configurado automáticamente |

El catálogo observado WEB depende de UI, idioma y cuenta. Disponibilidad de un control no certifica un flujo completo. No se afirma cubrir cada servicio futuro ni todo Creative Cloud/Photoshop/Lightroom/Illustrator/InDesign.

Fuentes y hashes: specs/image-provenance.json, specs/audio-video-provenance.json. Los cuatro ajustes AV corrigen inconsistencias documentadas con checks expected en specs/audio-video-errata.json.
