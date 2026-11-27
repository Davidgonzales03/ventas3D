# EMSERTEC · Tienda virtual con productos en 3D

Tienda en línea de computadoras y tecnología (Santa Cruz de la Sierra, Bolivia) donde cada producto
se puede girar y acercar en 3D, con panel administrativo para ventas, entregas, inventario y compras.

| Parte | Tecnología | Documentación |
|---|---|---|
| API | Django 6.1 · Strawberry GraphQL · PostgreSQL · JWT | [backend/README.md](backend/README.md) |
| Tienda y panel | React 19 · Vite · Tailwind 4 · Apollo Client · React Three Fiber · Motion | [frontend/README.md](frontend/README.md) |
| Producción | Docker Compose · Caddy (HTTPS automático) · gunicorn | [DESPLIEGUE.md](DESPLIEGUE.md) |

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
cd frontend && npx oxlint src && npm run build     # calidad y compilación
cd frontend && npm run validar:gql                  # consultas del frontend contra el schema real
```
