# Validación v0.2 — 2026-12-02

Local: macOS, Node v24.14.1, npm 11.11.0. No cuentas, credenciales reales, OAuth real, Adobe UI ni generación.

- Build TypeScript raíz: PASS.
- `npm test`: 27 tests PASS, incluidos los29 contratos API (14 Image y15 AudioVideo) con payloads sintéticos, métodos/URLs reales derivados de OpenAPI y fetch/OAuth simulados. Validación de gates, planes únicos, UNKNOWN sin retry, transferencias, assets/paths/hashes, límite de respuestas y configuración.
- `npm run smoke`: PASS SDK MCP real sobre stdio, initialize/listTools16/status, preparación local y rechazo de ejecución API desactivada; cero upstreams conectados.
- Backend WEB: build PASS; 31 tests de navegador simulado PASS, incluyendo acciones observadas, IDs/TTL, revalidación, consentimiento, chooser, uploads por buffer/hash, single-use y UNKNOWN.
- Handshake backend WEB con SDK: seis herramientas (login, dos atajos, observe/prepare/execute); observar antes del login responde LOGIN_REQUIRED sin abrir navegador.
- Integridades: specs originales/erratas y fuentes/build del backend WEB sellados por hashes locales. No garantizan integridad frente a quien pueda modificar código y manifests juntos.
- `npm audit --omit=dev`: revisión de wrapper y backend registrada en JSON locales; estado temporal del feed, no garantía de ausencia de fallos.

La CI declarada usa Windows/Ubuntu y Node24 con mocks, sin secretos ni instalación de Chromium. Ver el resultado de Actions en cada commit publicado; este archivo no declara ejecución de CI ni Windows PASS anticipadamente.

Pendiente: runtime Windows humano, instalación Chromium en destino, versiones reales de los tres clientes, login/SSO/MFA, entitlements API por familia, comportamiento/outputs/facturación Adobe y cada flujo de UI real. La API cubre los contratos fijados; la WEB ofrece operaciones sobre controles observados, no una certificación de que todos los flujos/canvas sean automatizables.
