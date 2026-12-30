# Residenciales: pruebas locales

El menú incluye **Residenciales**, con tres vistas:

- **Nuevas instalaciones:** solicitudes residenciales que aún no están completadas.
- **Detalles:** fallas del módem, cambios de contraseña y reconfiguraciones.
- **Instalados:** instalaciones completadas con su reporte y evidencias.

Un administrador o técnico puede usar **Completar** en una instalación pendiente. El formulario solicita No., zona, pueblo, cliente, IP, megas, tipo, corte, teléfono, ubicación, contraseña, técnico, fecha de instalación, número de equipos y costo de instalación. Solo se solicitan fotos del contrato y de la instalación, con al menos una obligatoria de cada apartado y carga de varias imágenes, incluso más de dos. Los datos y todas las fotos se conservan en el reporte. Los reportes anteriores siguen mostrando sus evidencias y forma de pago existentes. El registro pasa a Instalados después de confirmar el guardado. Si el guardado falla, el formulario conserva los datos y las imágenes para reintentar.

El No. se asigna en el servidor como **NEWR-001**, **NEWR-002**, etc., y no es editable. La tabla `residential_folios` conserva el consecutivo aunque un registro sea eliminado. Al inicializar el esquema se numeran las instalaciones existentes por fecha de creación e ID. Zona y Técnico usan los catálogos existentes. Megas inicia con **5x7Mbps**; un administrador puede agregar opciones compartidas mediante el botón Agregar. Las opciones se guardan en `app_settings` usando una clave por opción, sin sobrescribir las agregadas simultáneamente por otros usuarios. Tipo permite **PAGO / CONTRATO**, Corte **1 AL 5 / 15 AL 20 / N/A**, equipos **2 / 4** y costo **1500 / 2500 / N/A**. N/A se conserva como texto en el reporte.

Los técnicos tienen un acceso a Residenciales en el encabezado de Planificar y un botón para volver a su ruta.

## Iniciar el entorno

Desde la raíz del proyecto:

```powershell
npx wrangler dev --local --ip 127.0.0.1 --port 8787 --persist-to .wrangler-residential-test
```

Usar `--local` y la carpeta `.wrangler-residential-test` mantiene la base del emulador separada de producción y de las otras bases locales. La configuración actual no tiene bindings remotos. El comando no despliega cambios.

En otra terminal:

```powershell
node scripts/seed-residential-local-test.cjs
```

Ese script solo usa el explorador del emulador en `127.0.0.1:8787`; crea datos ficticios y no restablece registros existentes. Las cuentas de demostración son:

| Perfil | Usuario | Contraseña local |
| --- | --- | --- |
| Administrador | `admin.residencial` | `Residenciales2026!` |
| Técnico | `tecnico.residencial` | `Residenciales2026!` |

Abrir <http://127.0.0.1:8787/login> y después <http://127.0.0.1:8787/ordenes?detailKind=residential>.

## Verificación

```powershell
node scripts/test-residential-workspace.cjs
```

La prueba usa SQLite en memoria para comprobar las tres vistas, los totales antes de paginar, la exclusión de registros eliminados y de otros módulos, la persistencia del reporte con evidencias y la búsqueda por folio residencial. También comprueba roles y campos obligatorios.

La actualización del formulario comprueba los 15 campos, importes válidos, cuatro fotos por apartado, eliminación de fotos, guardado como administrador y persistencia de todos los datos. `test-new-installation-completed.cjs` falla en una expresión antigua de `includeMapCatalog`; esa expresión tampoco coincide con el código de HEAD.

Se verificó en navegador el registro como administrador y como técnico, el guardado y la consulta posterior del reporte, la conservación del formulario ante un fallo simulado y el formulario móvil de 390 px.

La prueba heredada `test-detail-persistence-and-wake-reload.cjs` sigue fallando en su comprobación del mensaje administrativo en Planificar; se comprobó el mismo fallo con el código de HEAD anterior a este cambio. La prueba antigua de inicialización usa un DOM simulado sin `replaceChildren`, por lo que tampoco termina. La inicialización del módulo se verificó en el navegador real.
