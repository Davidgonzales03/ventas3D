# VENTA-3D · Backend

API GraphQL de la tienda (Django 6.1 + Strawberry-Django + PostgreSQL).

## Puesta en marcha

```bash
cd backend
python -m venv venv
venv\Scripts\pip install -r requirements-dev.txt
copy .env.example .env            # completar DB_PASSWORD, SECRET_KEY, etc.
venv\Scripts\python manage.py migrate
venv\Scripts\python manage.py seed_inicial      # roles, categorías, marcas, tienda, tarifas
venv\Scripts\python manage.py createsuperuser   # queda en el rol Administrador
venv\Scripts\python manage.py cargar_demo       # opcional: 17 productos DEMO-* (5 con modelo 3D CC0)
venv\Scripts\python manage.py runserver
```

- GraphiQL: http://localhost:8000/graphql/ (en modo DEBUG)
- Admin de Django: http://localhost:8000/admin/

## Pruebas

```bash
venv\Scripts\python manage.py test                  # todas
venv\Scripts\python manage.py test apps.ventas      # un módulo
venv\Scripts\python manage.py test apps.ventas.tests.PreventaTests   # una clase
```

Las pruebas crean una base de datos temporal (`test_venta_3d`) y no tocan la real.
Los helpers compartidos están en `apps/core/testing.py`.

## Organización

Cada módulo en `apps/` tiene:

| Archivo | Contenido |
|---|---|
| `models.py` | Tablas (nombres de la BD en español, p. ej. `id_producto`) |
| `services.py` | Reglas de negocio (transacciones, validaciones, stock) |
| `types.py` | Tipos GraphQL |
| `schema.py` | Queries y mutaciones (permisos con `con_permiso(...)`) |
| `tests.py` | Pruebas de la API |

Módulos: `usuarios`, `roles`, `catalogo`, `inventario`, `compras`, `ventas`, `pagos`, `entregas`, `reportes`
y `core` (base común: JWT, errores, archivos, utilidades de GraphQL y pruebas).

## Tareas programables

```bash
venv\Scripts\python manage.py expirar_pedidos   # cancela pedidos QR impagos fuera de plazo y vence devoluciones no devueltas a tiempo
venv\Scripts\python manage.py respaldar         # respaldo de la base (pg_dump) y de media/ en respaldos/, conserva los últimos 7
```

`respaldar` busca `pg_dump` en el PATH o en `C:/Program Files/PostgreSQL/*/bin` (o en la variable `PG_DUMP`).
Las dos tareas se pueden programar con el Programador de tareas de Windows (o `cron` en Linux).

## Reglas configurables

En `config/settings.py` → `VENTAS` (todas se pueden cambiar desde el `.env`):

| Variable | Por defecto | Para qué |
|---|---|---|
| `HORAS_PARA_REPORTAR_DANIO` | 48 | Plazo desde la entrega para reportar un producto dañado |
| `PORCENTAJE_REEMBOLSO_DANIO` | 60 | % del precio de los productos dañados que se reembolsa (el envío no) |
| `DIAS_PARA_DEVOLVER` | 7 | Días desde el reporte para traer o enviar el producto; después la devolución vence |

## Datos de demostración

`cargar_demo` crea productos con código `DEMO-*` en todas las categorías (5 con modelo 3D, 2 en preventa)
y registra su stock con un ingreso de inventario. `cargar_demo --borrar` los elimina junto con sus archivos.

`cargar_redragon` carga un catálogo real de ~60 productos Redragon (teclados, mouse, audio, mandos, streaming,
monitores, combos, componentes y mobiliario gamer) con foto principal, galería, descripción y especificaciones,
precios aproximados del mercado boliviano y stock inicial. Los datos e imágenes están en `demo/redragon/`
(se bajaron de redragon.es con `demo/redragon/descargar.py`; para ajustar nombres o precios: editar `SELECCION`
en ese script, correr `descargar.py --solo-datos` y luego `cargar_redragon --actualizar`).
`--ocultar-demo-sin-foto` desactiva los productos DEMO-* sin imagen y `--borrar` elimina los RD-*.
Las imágenes y textos son de Redragon: para publicarlos, confirmar que EMSERTEC puede usarlos como revendedor.

`cargar_ventas_demo` genera unos 3 meses de historial para que el dashboard y los reportes tengan datos:
~100 pedidos (entregados, en curso, cancelados y uno con comprobante en revisión), pagos QR y en efectivo,
4 preventas pagadas, clientes de muestra (`@emsertec.demo`, sin acceso) y un repartidor demo. El stock vendido
se repone antes con 2 compras a proveedores demo, así el stock final no cambia. `cargar_ventas_demo --borrar`
deshace todo (hay que hacerlo antes de `cargar_demo --borrar`).

## Correo

"Olvidé mi contraseña" envía un enlace (vale 1 hora, un solo uso) a `FRONTEND_URL/restablecer/...`.
Sin `EMAIL_USUARIO` en el `.env`, el correo se imprime en la consola de `runserver`. Para enviarlo de verdad con
Gmail: activar la verificación en 2 pasos, crear una [contraseña de aplicación](https://myaccount.google.com/apppasswords)
y poner `EMAIL_USUARIO=tu-cuenta@gmail.com` y `EMAIL_PASSWORD=<las 16 letras>`.

Los modelos 3D están en `demo/modelos/` y son de dominio público (CC0): Classic Laptop, Gamepad, Circuit Board
y Television 02 de [Poly Haven](https://polyhaven.com), y BoomBox de los
[glTF Sample Assets de Khronos](https://github.com/KhronosGroup/glTF-Sample-Assets). Se optimizaron con
`npx @gltf-transform/cli optimize <entrada> <salida.glb> --compress meshopt --texture-compress webp --texture-size 2048 --simplify false`
(de 4-12 MB a 0,4-1,8 MB cada uno).
