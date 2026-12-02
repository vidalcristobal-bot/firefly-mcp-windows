# Avisos de terceros

Proyecto local bajo Apache License 2.0 (`LICENSE`). No es producto oficial Adobe ni está certificado por Adobe. Las marcas pertenecen a sus titulares.

- **AdobeDocs/ffs-firefly-api**: OpenAPI original fijado al commit `1027f559cdb1509a61b34e2f2da9618ec431f2cb`, Apache-2.0. Licencia completa: `specs/LICENSE-image.txt`. URL y SHA256 en `specs/image-provenance.json`.
- **AdobeDocs/ffs-audio-video-API**: OpenAPI original fijado al commit `5cb1fac3ef383dff8c43f239b49b7e350577c797`, Apache-2.0. Licencia completa: `specs/LICENSE-audio-video.txt`. URL y SHA256 en `specs/audio-video-provenance.json`. Cuatro correcciones de inconsistencia se mantienen separadas en `specs/audio-video-errata.json`, con valores previos y justificación/fuente.
- **peroxide-dev/adobe-firefly-mcp**: backend web derivado del commit `2942e6b306fef2a7a5c91a6b20c74ac4cec56b94`, MIT, copyright Anik. Licencia completa: `review/web/LICENSE`. Entrada y comportamiento reemplazados por el fork mínimo endurecido/asistido descrito en `docs/WEB-ASSISTED.md`. No se publica el árbol legacy inseguro.
- **@modelcontextprotocol/sdk 1.32.2**, **Zod 4.6.7**, **AJV 8.20.0**, **ajv-formats 3.0.1**: MIT; versiones e integridades en package-lock. Licencias se incluyen con los paquetes instalados.
- **Playwright 1.61.1**: Apache-2.0. Chromium y sus terceros conservan avisos propios en la instalación explícita del navegador. No se distribuyen binarios Chromium en el ZIP.
- TypeScript, @types/node, herramientas de test y transitivas: versiones/integridades fijadas por lockfiles, licencias de cada paquete.

v0.2 no distribuye ni ejecuta el backend API Focus-GTS usado en el diseño v0.1. La API v0.2 es una implementación HTTP dirigida por OpenAPI oficial. No hereda sus 19 herramientas ni funciones Photoshop/Lightroom.

Las fuentes originales de especificaciones se preservan. Los cambios locales de software y erratas se señalan en los documentos de revisión. El uso de servicios Adobe exige cuentas, autorizaciones y términos correspondientes; la licencia del código no concede acceso a los servicios.
