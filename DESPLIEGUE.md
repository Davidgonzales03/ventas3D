# Publicar EMSERTEC en internet

La tienda corre en un servidor Linux con Docker: **PostgreSQL + Django (gunicorn) + Caddy**.
Caddy sirve la tienda, los archivos subidos y obtiene el certificado HTTPS solo (Let's Encrypt).

```
Internet ──HTTPS──► Caddy ─┬─ /            → tienda (React compilado)
                           ├─ /graphql/    → Django (API)
                           ├─ /admin/      → Django (admin)
                           └─ /media/      → fotos, modelos 3D y comprobantes (volumen)
                     Django ──► PostgreSQL (volumen)
```

## Lo que necesitas

1. **Un servidor (VPS)** con Ubuntu 24.04, 2 GB de RAM y 25 GB de disco como mínimo
   (DigitalOcean, Hetzner, Contabo, Vultr… desde unos 5 USD al mes).
2. **Un dominio** (por ejemplo `emsertec.com` o uno `.bo`) con un registro **A** que apunte a la IP del servidor.
   Para probar sin comprar dominio sirve uno gratuito tipo `emsertec.duckdns.org`.
3. **Una cuenta de Gmail** con verificación en 2 pasos y una
   [contraseña de aplicación](https://myaccount.google.com/apppasswords) (16 letras) para los correos de
   "Olvidé mi contraseña".

## Primera instalación

```bash
# 1. En el servidor: instalar Docker
curl -fsSL https://get.docker.com | sh

# 2. Traer el proyecto
git clone <url-del-repositorio> emsertec && cd emsertec

# 3. Configurar
cp .env.produccion.example .env
nano .env        # DOMINIO, SECRET_KEY, DB_PASSWORD, EMAIL_USUARIO, EMAIL_PASSWORD…

# 4. Levantar (la primera vez tarda unos minutos en compilar)
docker compose up -d --build

# 5. Datos iniciales y el administrador
docker compose exec backend python manage.py seed_inicial
docker compose exec backend python manage.py createsuperuser

# 6. (Opcional) productos y ventas de demostración
docker compose exec backend python manage.py cargar_demo
docker compose exec backend python manage.py cargar_redragon --ocultar-demo-sin-foto
docker compose exec backend python manage.py cargar_ventas_demo
```

Listo: `https://<tu-dominio>` es la tienda y `https://<tu-dominio>/panel` el panel.
Después, en el panel: **Almacenes → Tienda Central** con las coordenadas exactas de la tienda
(se usan para calcular el delivery) y revisa **Tarifas de envío**.

## Actualizar a una versión nueva

```bash
git pull
docker compose up -d --build     # aplica las migraciones al iniciar
```

## Copias de seguridad

```bash
# Base de datos
docker compose exec db pg_dump -U emsertec emsertec | gzip > respaldo-$(date +%F).sql.gz
# Archivos subidos (fotos, modelos 3D, comprobantes)
docker run --rm -v emsertec_media:/datos -v "$PWD":/respaldo alpine tar czf /respaldo/media-$(date +%F).tar.gz -C /datos .
```

Restaurar la base: `gunzip -c respaldo.sql.gz | docker compose exec -T db psql -U emsertec emsertec`.

## Problemas comunes

| Síntoma | Qué revisar |
|---|---|
| El navegador dice "no seguro" o no abre | El registro A del dominio apunta a la IP del servidor y los puertos 80/443 están abiertos en el firewall. Ver `docker compose logs web`. |
| "Bad Request (400)" | `DOMINIO` en `.env` debe ser exactamente el dominio, sin `https://` ni `/`. |
| No llegan los correos | `EMAIL_USUARIO` / `EMAIL_PASSWORD` (contraseña de aplicación, no la de Gmail). Ver `docker compose logs backend`. |
| Ver errores de la API | `docker compose logs -f backend` |

## Probarlo en la PC antes de publicar

Con Docker Desktop, en la carpeta del proyecto: crear `.env` desde `.env.produccion.example` con
`DOMINIO=localhost` y ejecutar `docker compose up -d --build`. La tienda queda en `https://localhost`
(el navegador avisa que el certificado es local: es normal en esta prueba).
