# API de EMSERTEC (Django + gunicorn). Los archivos subidos y los estáticos viven en volúmenes (/datos/...).
FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    MEDIA_ROOT=/datos/media \
    STATIC_ROOT=/datos/static

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN useradd --create-home emsertec \
    && mkdir -p /datos/media /datos/static \
    && chown -R emsertec /datos \
    && chmod +x entrypoint.sh
USER emsertec

EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/salud/', timeout=4)"
ENTRYPOINT ["./entrypoint.sh"]
