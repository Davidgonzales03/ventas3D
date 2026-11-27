import math
import unicodedata
from decimal import ROUND_HALF_UP, Decimal

RADIO_TIERRA_KM = 6371.0088


def distancia_km(lat1, lon1, lat2, lon2):
    """Distancia en línea recta (fórmula de Haversine), en kilómetros."""
    lat1, lon1, lat2, lon2 = map(math.radians, map(float, (lat1, lon1, lat2, lon2)))
    a = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    km = 2 * RADIO_TIERRA_KM * math.asin(math.sqrt(a))
    return Decimal(str(km)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


def normalizar_texto(texto):
    """'Santa Cruz de la Sierra ' -> 'santa cruz de la sierra' (sin tildes ni mayúsculas)."""
    sin_tildes = unicodedata.normalize('NFKD', texto or '').encode('ascii', 'ignore').decode()
    return ' '.join(sin_tildes.lower().split())
