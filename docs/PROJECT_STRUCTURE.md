# Estructura del proyecto

## Archivos principales

- `worker.js`: API de Cloudflare Worker y guardado en D1.
- `relational-store.js`: capa de acceso relacional en D1.
- `wrangler.jsonc`: configuracion de deploy de Cloudflare y `migrations_dir`.
- `schema-relational-v3.sql`: esquema relacional completo para D1 y tests locales.
- `migrations/`: migraciones SQL ordenadas para D1 (`0001_relational_v4_baseline.sql`, `0002_cleanup_obsolete_tables_v4.sql`).
- `public/`: unicos archivos que se publican en la web.

## Carpeta public

- `public/*.html`: estructura de cada pantalla.
- `public/assets/css/style.css`: estilos globales compartidos.
- `public/assets/css/plan-ui-v2.css` y `public/assets/css/technician-polish.css`: estilos de planificación y vista móvil del técnico.
- `public/assets/js/api.js`: estado global, sincronización y helpers compartidos.
- `public/assets/js/common.js`: navegación, permisos, OCR/código de barras y UI común.
- `public/assets/js/planificar.js`, `planificar-plans.js`, `planificar-maps-modals.js`: lógica modular de planificación y vista técnico.
- `public/assets/js/ordenes.js`, `ordenes-modals.js`, `residenciales.js`: lógica modular de detalles físicos, red y residenciales.
- `public/assets/js/*.js`: lógica específica del resto de pantallas.
- `public/assets/brand/`: logos e imágenes públicas.

## Carpetas que no se publican

- `archive/data/`: respaldos SQL, JSON y CSV. No deben estar dentro de `public/`.
- `archive/migrations/`: migraciones SQL históricas ya aplicadas.
- `archive/dev-scripts/`: scripts temporales usados para pruebas o extraccion.
- `archive/legacy-assets/`: copias antiguas que ya no usa el deploy actual.
- `docs/changelog/`: notas historicas de versiones.
- `docs/deploy/`: notas de despliegue y sincronizacion.

## Regla importante

No guardar respaldos de base de datos, CSV privados o exportaciones dentro de `public/`, porque esa carpeta se sirve en la web.
