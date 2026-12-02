# Revisión API v0.2

El runtime API ya no lanza Focus-GTS ni ningún wrapper tercero. Consume HTTP oficial desde 29 operaciones registradas en las dos especificaciones AdobeDocs fijadas por commit/digest. `specs/manifest.json` se verifica antes de compilar los schemas en memoria. Las fuentes originales se conservan sin modificación; cuatro erratas AV documentadas se aplican solo si coinciden sus valores esperados.

Validación JSON Schema draft2020 con AJV, formatos URI/UUID/UUID4/números/timecode/ratio definidos, estructura de path/query/header estricta y cuerpos según schemas oficiales. Describe presenta todas las variantes de entrada, incluidas referencias y operaciones asíncronas. Binary denota asset registrado y multipart materializa request JSON + files reales. No se implementan endpoints inferidos.

OAuth S2S por familia; credenciales solo de env; token cache independiente por scopes/familia, sin logs ni vista parcial de token. Headers del caller no pueden alterar Authorization, api-key, user-token, Host ni Content-Type incoherente. x-user-token solo de env explícito. Dominios API exactos: ims-na1.adobelogin.com, firefly-api.adobe.io, audio-video-api.adobe.io. Redirect:error, deadlines, respuesta acotada. No sandbox del sistema operativo.

Planes inmutables y de un solo uso, cinco minutos de vigencia, confirmación de generación/transfer/cancel según efecto. URLs de medios también cuentan como transferencia. Upload firmado a proveedores permitidos usa credenciales de firma de la propia URL, sin headers Adobe. DNS privado/loopback bloqueado para storage y redirects prohibidos; solo hosts controlados por proveedores allowlisted. Descarga solo desde artifact IDs de respuestas, con path/bytes/sobrescritura acotados.

Las pruebas mock verifican las29 operaciones contra fixtures y URLs/métodos reales derivados de specs; no verifican acceso enterprise, outputs de cuenta, facturación ni calidad. Fixtures Image son sintéticos mínimos conforme al schema; AV combina ejemplos oficiales con IDs/URLs sintéticos. Tokens y credenciales de tests son cadenas falsas dirigidas exclusivamente al fetch simulado.
