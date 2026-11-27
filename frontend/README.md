# EMSERTEC · Frontend

Tienda pública, cuenta del cliente y panel administrativo en una sola aplicación React.

## Puesta en marcha

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (con el backend corriendo en :8000)
```

Vite reenvía `/graphql` y `/media` a Django (`vite.config.js`), así que no hace falta CORS en desarrollo.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compila para producción en `dist/` |
| `npx oxlint src` | Revisión de código |
| `npm run validar:gql` | Valida cada consulta `gql` contra el schema real del backend (requiere backend y `npm run dev`) |

## Organización (`src/`)

| Carpeta | Contenido |
|---|---|
| `router.jsx` | Rutas; las páginas se descargan al visitarlas (`lazy`) |
| `layouts/` | Tienda, acceso (login/registro), panel y raíz (indicador de carga y títulos) |
| `pages/tienda`, `pages/cuenta`, `pages/acceso` | Tienda pública, "Mi cuenta" y acceso |
| `pages/panel/` | Panel por módulo: `operacion`, `catalogo`, `inventario`, `compras`, `admin` |
| `components/panel/` | Piezas del panel: `Maestro` (CRUD por configuración), `Tabla`, `PanelLateral`, `Movimientos`, `AccionesEntrega`… |
| `components/visor3d/` | Visor 3D (React Three Fiber + drei), con HDRI y Draco locales en `public/` |
| `panel/menu.js` | Secciones del panel y el permiso que exige cada una |
| `auth/`, `apollo/`, `carrito/` | Sesión (JWT), cliente GraphQL y carrito (localStorage) |

## Convenciones

- Los enums de GraphQL llegan por **nombre** en mayúsculas (`PENDIENTE`, `RETIRO_TIENDA`…); sus textos están en `utilidades/estados.js`.
- Todo objeto anidado con `id` se pide **con** su `id` (si no, la caché de Apollo entra en conflicto).
- Los `.jsx` exportan solo componentes; constantes y funciones compartidas van en archivos `.js`.
- Fragmentos de campos reutilizados: constantes `CAMPOS_*` (el validador las expande).
