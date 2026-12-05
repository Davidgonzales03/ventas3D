# EMSERTEC · Tienda virtual con productos en 3D

Tienda en línea de computadoras y tecnología (Santa Cruz de la Sierra, Bolivia) donde cada producto
se puede girar y acercar en 3D, con panel administrativo para ventas, entregas, inventario y compras.

| Parte | Tecnología | Documentación |
|---|---|---|
| API | Django 6.1 · Strawberry GraphQL · PostgreSQL · JWT | [backend/README.md](backend/README.md) |
| Tienda y panel | React 19 · Vite · Tailwind 4 · Apollo Client · React Three Fiber · Motion | [frontend/README.md](frontend/README.md) |
| Producción | Docker Compose · Caddy (HTTPS automático) · gunicorn | [DESPLIEGUE.md](DESPLIEGUE.md) |

## Qué hace

| Área | Funcionalidades |
|---|---|
| Tienda | Catálogo con visor 3D y realidad aumentada, carrito, checkout con retiro en tienda, delivery por distancia o envío a otro departamento por flota, preventas |
| Pagos | QR con Libélula (se confirma solo) o, sin Libélula, el **QR de cobro de la tienda** (se carga en el panel) con comprobante que se revisa en *Pagos*; efectivo al retirar o contra entrega |
| Devoluciones | El cliente reporta productos dañados (48 h desde la entrega, con foto) y devuelve solo esos; reembolso del 60 % de su precio en efectivo o, desde otro departamento, por QR; vencen si no llegan en 7 días |
| Inventario | Stock por almacén, ingresos, egresos, compras a proveedores y **productos dañados** (garantía con el proveedor, reparado = vuelve al stock con un ingreso, o desechado = pérdida) |
| Control de ventas | **Caja diaria** (entradas, salidas y efectivo esperado por día), **utilidad bruta y margen** con el costo guardado al vender, exportación de pedidos a CSV |
| Dashboards | Ventas, inventario, entregas, compras y clientes; reportes con CSV e impresión |
| Respaldos | `python manage.py respaldar`: base de datos + archivos subidos, conserva los últimos 7 |

## Desarrollo en la PC

```bash
# API (http://localhost:8000)
cd backend
venv\Scripts\python manage.py runserver

# Tienda y panel (http://localhost:5173): Vite reenvía /graphql y /media a Django
cd frontend
npm run dev
```

La primera vez, seguir la puesta en marcha de cada README (entorno virtual, `.env`, migraciones y datos iniciales).

## Verificaciones

```bash
cd backend && venv\Scripts\python manage.py test   # pruebas de la API
cd frontend && npm test                            # pruebas del frontend (Vitest)
cd frontend && npm run lint && npm run build       # calidad y compilación
cd frontend && npm run validar:gql                  # consultas del frontend contra el schema real
```

## Respaldos

```bash
cd backend
venv\Scripts\python manage.py respaldar             # backend/respaldos/respaldo_<fecha>/ (base.dump + media.zip)
```

Conserva los últimos 7 (`--conservar N`) y se puede guardar en otra carpeta o disco (`--destino D:/copias`).
Para restaurar, ver el encabezado de `backend/apps/core/management/commands/respaldar.py`.
