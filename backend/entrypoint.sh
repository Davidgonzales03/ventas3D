#!/bin/sh
# Al iniciar el contenedor: aplica migraciones, copia los estáticos del admin y levanta gunicorn.
set -e

python manage.py migrate --noinput
python manage.py collectstatic --noinput --verbosity 0

exec gunicorn config.wsgi:application \
    --bind 0.0.0.0:8000 \
    --workers "${GUNICORN_WORKERS:-3}" \
    --timeout 300 \
    --access-logfile - \
    --forwarded-allow-ips '*'
