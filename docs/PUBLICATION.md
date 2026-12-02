# Publicación y validación reproducible

Este proyecto se prepara para publicación pública por solicitud de su propietario. La publicación debe contener únicamente código, especificaciones públicas fijadas, licencias, pruebas con datos sintéticos y documentación de uso. Excluir credenciales, perfiles de navegador, sesiones, archivos multimedia de usuarios, dependencias instaladas, cachés, registros y configuraciones personales generadas.

El workflow `.github/workflows/ci.yml` ejecuta pruebas en runners estándar Ubuntu y Windows con Node.js 24. Instala dependencias desde lockfiles con scripts de instalación desactivados. Los adaptadores y la generación permanecen deshabilitados; no recibe secretos de Adobe, no instala Chromium y no hace pruebas de consumo. Las acciones oficiales se fijaron a commits verificados en GitHub el 2 de diciembre de 2026: checkout v7.0.1 y setup-node v7.2.0.

Hasta observar un run terminado, el workflow es una configuración preparada, no evidencia de que Windows haya pasado. Un resultado satisfactorio valida compilación, contratos y transporte con dobles; no valida inicio de sesión, interfaz Firefly real, permisos empresariales, créditos ni resultados generados.

La matriz de cobertura y los documentos de procedencia deben distinguir APIs implementadas desde contratos oficiales, automatización web asistida y funciones no verificadas con una cuenta real. La publicación del repositorio no convierte este proyecto comunitario en un producto oficial de Adobe.
