"""Descarga el catálogo Redragon (redragon.es) que usa `manage.py cargar_redragon`.

Para cada producto elegido guarda en esta carpeta:
- catalogo.json: nombre, modelo, categoría, precio (Bs, estimado para Bolivia), descripción y especificaciones.
- imagenes/<codigo>.webp (foto del producto) y imagenes/<codigo>-1.webp… (fotos de ambiente para la galería).

Uso (una sola vez, con internet): venv\\Scripts\\python demo\\redragon\\descargar.py
Las imágenes y textos son de Redragon; EMSERTEC las usa como revendedor de la marca.
"""

import html
import io
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

SITIO = 'https://redragon.es/products/'
CARPETA = Path(__file__).resolve().parent
AGENTE = 'Mozilla/5.0 (EMSERTEC catalogo; contacto: tienda)'
MAX_GALERIA = 4

# (ruta en redragon.es, código EMSERTEC, categoría EMSERTEC, precio Bs, nombre en la tienda, extras)
# Precios aproximados del mercado boliviano 2026 (referencias: Tecnogamer, Solo Gamer Bolivia).
SELECCION = [
    # ---------------- Teclados
    ('best-seller/ucal-pro-black/', 'RD-K673P', 'Teclados', 690, 'Teclado mecánico Redragon Ucal Pro K673 Black', {'destacado': True}),
    ('best-seller/k552rgb-m-kumara-magnetic/', 'RD-K552M', 'Teclados', 890, 'Teclado magnético Redragon Kumara K552 Magnético', {'destacado': True}),
    ('best-seller/fizz-magnetic/', 'RD-K617M', 'Teclados', 790, 'Teclado magnético 60% Redragon Fizz K617 Magnético', {}),
    ('best-seller/eisa-k686wbg/', 'RD-K686P', 'Teclados', 990, 'Teclado mecánico Redragon Eisa Pro K686 WBG', {}),
    ('best-seller/k737b-rgb-pro-uranus-pro/', 'RD-K737P', 'Teclados', 1090, 'Teclado mecánico Redragon Uranus Pro K737', {}),
    ('best-seller/k724rgb-pro-ucal-lcd-pro/', 'RD-K724', 'Teclados', 1290, 'Teclado mecánico Redragon Ucal LCD K724 con pantalla', {'destacado': True}),
    ('best-seller/k719rgb-pro-eisa-lcd-pro/', 'RD-K719', 'Teclados', 1390, 'Teclado mecánico Redragon Eisa LCD K719 con pantalla', {}),
    ('best-seller/volcano-pro-k526/', 'RD-K526P', 'Teclados', 1190, 'Teclado mecánico Redragon Volcano Pro K526', {}),
    ('best-seller/kumara-k552-br/', 'RD-K552', 'Teclados', 590, 'Teclado mecánico TKL Redragon Kumara K552 Black Rainbow', {}),
    ('best-seller/dragonborn-k630-white/', 'RD-K630W', 'Teclados', 490, 'Teclado mecánico 60% Redragon Dragonborn K630 White', {}),
    ('best-seller/horus-k621-black-tkl/', 'RD-K621', 'Teclados', 790, 'Teclado low profile Redragon Horus K621 TKL', {}),
    ('best-seller/eisa-xl-lcd-pro/', 'RD-EISAXL', 'Teclados', 1590, 'Teclado mecánico Redragon Eisa XL LCD Pro', {'preventa_dias': 30}),
    # ---------------- Mouse
    ('best-seller/m999-king-ultra/', 'RD-M999', 'Mouse', 890, 'Mouse inalámbrico Redragon King Ultra M999', {'destacado': True}),
    ('best-seller/m997-pro-1k-prism-pro/', 'RD-M997', 'Mouse', 590, 'Mouse inalámbrico Redragon Prism Pro M997', {'preventa_dias': 21}),
    ('best-seller/king-pro-4k-m916-black/', 'RD-M916-4K', 'Mouse', 690, 'Mouse inalámbrico Redragon King Pro 4K M916', {'destacado': True}),
    ('best-seller/st4r-m917/', 'RD-M917', 'Mouse', 490, 'Mouse inalámbrico Redragon St4r Pro M917', {}),
    ('best-seller/k1ng-m724/', 'RD-M724', 'Mouse', 390, 'Mouse inalámbrico Redragon King M724', {}),
    ('best-seller/invader-m719-wireless/', 'RD-M719W', 'Mouse', 290, 'Mouse inalámbrico Redragon Invader M719', {}),
    ('best-seller/storm-pro-m808-ks-white/', 'RD-M808W', 'Mouse', 350, 'Mouse inalámbrico Redragon Storm Pro M808 White', {}),
    ('best-seller/mouse-gamer-redragon-cobra-fps/', 'RD-M711', 'Mouse', 220, 'Mouse gamer Redragon Cobra FPS M711', {}),
    ('best-seller/impact-m908/', 'RD-M908', 'Mouse', 290, 'Mouse gamer MMO Redragon Impact M908', {}),
    # ---------------- Audio
    ('best-seller/zeus-pro/', 'RD-H510P', 'Audio', 890, 'Audífonos inalámbricos Redragon Zeus Pro H510', {'destacado': True}),
    ('best-seller/zeus-x-white/', 'RD-H510XW', 'Audio', 690, 'Audífonos gamer Redragon Zeus X H510 White', {}),
    ('best-seller/h510-lit/', 'RD-H510L', 'Audio', 490, 'Audífonos gamer Redragon Zeus Lite H510', {}),
    ('best-seller/h541-cragblade/', 'RD-H541', 'Audio', 590, 'Audífonos gamer Redragon Cragblade H541', {}),
    ('best-seller/vibecore-h610/', 'RD-H610', 'Audio', 690, 'Audífonos inalámbricos con ANC Redragon Vibecore H610', {}),
    ('best-seller/ire-pro-h848/', 'RD-H848', 'Audio', 790, 'Audífonos inalámbricos Redragon Ire Pro H848', {}),
    ('best-seller/hylas-h260-pink/', 'RD-H260P', 'Audio', 290, 'Audífonos gamer Redragon Hylas H260 Pink', {}),
    ('best-seller/gs821-airburst/', 'RD-GS821', 'Audio', 590, 'Barra de sonido Redragon Airburst GS821', {}),
    ('darknets-gs570/', 'RD-GS570', 'Audio', 450, 'Barra de sonido Redragon Darknets GS570', {}),
    # ---------------- Mandos
    ('best-seller/darkflame-g820/', 'RD-G820', 'Mandos', 490, 'Mando inalámbrico Redragon Darkflame G820', {}),
    ('best-seller/g832-kaiser/', 'RD-G832', 'Mandos', 590, 'Mando inalámbrico Redragon Kaiser G832', {'destacado': True}),
    ('best-seller/g831-wargrip/', 'RD-G831', 'Mandos', 390, 'Mando gamer Redragon Wargrip G831', {}),
    ('best-seller/juno/', 'RD-G818', 'Mandos', 350, 'Mando inalámbrico Redragon Juno G818', {}),
    ('best-seller/joystick-para-pc-harrow-pro-g808/', 'RD-G808P', 'Mandos', 290, 'Mando para PC Redragon Harrow Pro G808', {}),
    # ---------------- Streaming
    ('best-seller/cyberlens-gw911/', 'RD-GW911', 'Streaming', 690, 'Cámara web 4K Redragon Cyberlens GW911', {}),
    ('best-seller/vc321/', 'RD-VC321', 'Streaming', 890, 'Capturadora de video Redragon VC321', {}),
    ('best-seller/stellar-rdst11-2/', 'RD-STELLAR', 'Streaming', 990, 'Soporte para streaming Redragon Stellar (aro de luz, cámara y micrófono)', {}),
    ('best-seller/ragnaros-ss552/', 'RD-SS552', 'Streaming', 790, 'Botonera para streaming Redragon Ragnaros SS552', {}),
    ('best-seller/fenris/', 'RD-GM301', 'Streaming', 590, 'Micrófono para streaming Redragon Fenris GM301', {}),
    ('fobos-gw600/', 'RD-GW600', 'Streaming', 250, 'Cámara web Redragon Fobos GW600', {}),
    # ---------------- Monitores
    ('best-seller/azur-24/', 'RD-AZUR24', 'Monitores', 1490, 'Monitor gamer Redragon Azur 24"', {}),
    ('best-seller/mirror-27/', 'RD-MIRROR27', 'Monitores', 2290, 'Monitor gamer Redragon Mirror 27"', {'destacado': True}),
    ('best-seller/sapphire/', 'RD-SAPPHIRE', 'Monitores', 1290, 'Monitor portátil Redragon Sapphire 15,6"', {}),
    ('best-seller/monitor-onyx/', 'RD-ONYX', 'Monitores', 1590, 'Monitor portátil Redragon Onyx 16"', {}),
    # ---------------- Combos
    ('best-seller/s147/', 'RD-S147', 'Combos gamer', 790, 'Combo gamer Redragon S147 (teclado, mouse, audífonos y pad)', {}),
    ('best-seller/s146/', 'RD-S146', 'Combos gamer', 590, 'Combo gamer Redragon S146', {}),
    ('best-seller/s145/', 'RD-S145', 'Combos gamer', 450, 'Combo gamer Redragon S145', {}),
    # ---------------- Mousepads
    ('kunlun-l-p006/', 'RD-P006', 'Mousepads', 150, 'Mousepad gamer Redragon Kunlun L P006', {}),
    ('pisces-p016/', 'RD-P016', 'Mousepads', 90, 'Mousepad gamer Redragon Pisces P016', {}),
    # ---------------- Componentes de PC
    ('best-seller/wheeljack-gc606-black/', 'RD-GC606', 'Gabinetes', 890, 'Gabinete gamer Redragon Wheeljack GC606 Black', {}),
    ('best-seller/wheeljack-gc606-white/', 'RD-GC606W', 'Gabinetes', 920, 'Gabinete gamer Redragon Wheeljack GC606 White', {}),
    ('gc-ps010-850w/', 'RD-PS010', 'Fuentes de poder', 1150, 'Fuente de poder Redragon GC-PS010 850 W 80 Plus Gold', {}),
    ('gc-ps011-800w/', 'RD-PS011', 'Fuentes de poder', 890, 'Fuente de poder Redragon GC-PS011 800 W', {}),
    ('best-seller/rgps-full-modular-700-w-ps005/', 'RD-PS005', 'Fuentes de poder', 790, 'Fuente de poder modular Redragon RGPS 700 W PS005', {}),
    ('best-seller/ccw-1019/', 'RD-CCW1019', 'Refrigeración', 790, 'Refrigeración líquida Redragon CCW-1019', {}),
    ('best-seller/cc-1013/', 'RD-CC1013', 'Refrigeración', 290, 'Disipador para CPU Redragon CC-1013', {}),
    # ---------------- Mobiliario
    ('best-seller/el-orbit-es-mucho-mas-que-un-escritorio-gamer-es-diseno-orden-y-funcionalidad-en-una-sola-pieza/', 'RD-ORBIT', 'Mobiliario gamer', 2490, 'Escritorio gamer Redragon Orbit', {}),
    ('best-seller/silla-ergonomica-gamer-capricornus-c502/', 'RD-C502', 'Mobiliario gamer', 2190, 'Silla gamer ergonómica Redragon Capricornus C502', {'destacado': True}),
    ('best-seller/avalanche-rdsc10bs02/', 'RD-AVALANCHE', 'Mobiliario gamer', 4990, 'Cockpit para simulador Redragon Avalanche', {}),
    ('best-seller/volcano-rdpc26-volcano-rgb-rdpc26r-2/', 'RD-VOLCANO', 'Mobiliario gamer', 350, 'Soporte RGB para CPU Redragon Volcano', {}),
]

# Imágenes del sitio que no son del producto (menú, pie de página, íconos)
# En redragon.es la ficha del Mirror 27 tiene los valores corridos una fila; son las mismas filas que el Azur 24
ETIQUETAS_CORREGIDAS = {
    'RD-MIRROR27': [
        'Tamaño de pantalla', 'Tipo de panel', 'Brillo', 'NTSC', 'Contraste', 'Distancia del pixel', 'Resolución (H x V)',
        'Relación de aspecto', 'Tiempo de respuesta', 'Ángulo de visión', 'Superficie del panel', 'Color',
        'Frecuencia de actualización', 'Frecuencia máxima',
    ],
}
SIGLAS = {'dpi', 'rgb', 'usb', 'lcd', 'led', 'hz', 'pc', 'tkl', 'pbt', 'abs', 'ips', 'va', 'hdr', 'atx'}
IMAGENES_AJENAS = re.compile(r'favicon|Footer|ofimatica|Header-Mobile|megamenu|logo', re.I)


def bajar(url):
    url = urllib.parse.quote(url, safe=':/?=&%')  # algunas imágenes tienen tildes en el nombre
    pedido = urllib.request.Request(url, headers={'User-Agent': AGENTE})
    with urllib.request.urlopen(pedido, timeout=40) as respuesta:
        return respuesta.read()


def texto(fragmento):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', fragmento))).strip()


def analizar(pagina):
    """Descripción, especificaciones e imágenes de la ficha de un producto."""
    datos_ld = re.search(r'"@type":"WebPage".*?"description":"(.*?)"', pagina)
    descripcion = json.loads(f'"{datos_ld.group(1)}"') if datos_ld else ''
    principal = re.search(r'"thumbnailUrl":"(.*?)"', pagina)
    principal = principal.group(1).replace('\\/', '/') if principal else None

    inicio = pagina.find('product-section')
    fin = pagina.find('<footer', inicio)
    cuerpo = pagina[inicio:fin] if inicio > 0 else pagina

    secciones = []
    for titulo, detalle in re.findall(r'split__title">(.*?)</p>.*?split__description">(.*?)</p>', cuerpo, re.S):
        par = (texto(titulo), texto(detalle))
        if par[0] and par[1] and par not in secciones:
            secciones.append(par)

    especificaciones = []
    for titulo, valor in re.findall(r'<div class="spec">\s*<span class="title">(.*?)</span>\s*<span class="value">(.*?)</span>', cuerpo, re.S):
        nombre, val = texto(titulo).rstrip(':'), texto(valor).rstrip('.')
        if nombre and val and nombre not in [e['nombre'] for e in especificaciones]:
            especificaciones.append({'nombre': nombre, 'valor': val})

    imagenes = re.findall(r'https://redragon\.es/content/uploads/[^"\'\s)<>]+?\.(?:webp|png|jpe?g)', cuerpo)
    if not especificaciones:
        # Fichas antiguas: los datos vienen como JSON dentro del HTML (los arma Vue en el navegador)
        secciones, especificaciones, imagenes = _analizar_antigua(pagina)
        descripcion = descripcion or (secciones[0][1] if secciones else '')

    # La foto de portada (Header-Desktop / hero-desktop) va primero: es la mejor foto de ambiente
    plana = pagina.replace('\\/', '/')
    portada = re.search(r'https://redragon\.es/content/uploads/[^"\'\s)<>&]*(?:Header-Desktop|hero-desktop)[^"\'\s)<>&]*?\.(?:webp|png|jpe?g)', plana, re.I)
    galeria = [portada.group(0)] if portada else []
    for url in imagenes:
        if url != principal and url not in galeria and not IMAGENES_AJENAS.search(url) and not re.search(r'-\d+x\d+\.\w+$|mobile', url, re.I):
            galeria.append(url)
    return descripcion, secciones, especificaciones, principal, galeria[:MAX_GALERIA]


def _analizar_antigua(pagina):
    """Secciones, especificaciones e imágenes de las fichas con el diseño anterior del sitio."""
    datos = html.unescape(pagina)
    decodificador = json.JSONDecoder()

    def lista(clave):
        inicio = datos.find(f'"{clave}":')
        if inicio < 0:
            return []
        try:
            return decodificador.raw_decode(datos, inicio + len(clave) + 3)[0]
        except ValueError:
            return []

    nombres = [p.get('property_name', '').strip().rstrip(':').strip() for p in lista('properties')]
    variantes = lista('product_variants')
    valores = variantes[0].get('property_value', []) if variantes else []
    especificaciones = []
    for nombre, valor in zip(nombres, valores):
        valor = (valor.get('text') or '').strip().rstrip('.')
        if nombre and valor not in ('', '-'):
            nombre = ' '.join(p.upper() if p in SIGLAS else p for p in nombre.lower().split())
            especificaciones.append({'nombre': nombre[:1].upper() + nombre[1:], 'valor': valor[:1].upper() + valor[1:]})

    secciones, imagenes = [], []
    for marca in re.finditer(r'\{"type":"split"', datos):
        try:
            bloque = decodificador.raw_decode(datos, marca.start())[0]
        except ValueError:
            continue
        par = (texto(bloque.get('title') or ''), texto(bloque.get('description') or ''))
        if par[1] and par not in secciones:
            secciones.append(par)
        url = (bloque.get('image') or {}).get('url')
        if url and url not in imagenes:
            imagenes.append(url)
    return [s for s in secciones if s[0]] or secciones, especificaciones, imagenes


def guardar_webp(contenido, destino, lado_max, calidad, transparente):
    imagen = Image.open(io.BytesIO(contenido))
    imagen = imagen.convert('RGBA' if transparente and ('A' in imagen.getbands() or imagen.mode == 'P') else 'RGB')
    imagen.thumbnail((lado_max, lado_max))
    imagen.save(destino, 'WEBP', quality=calidad, method=6)


def main():
    (CARPETA / 'imagenes').mkdir(exist_ok=True)
    catalogo = []
    for ruta, codigo, categoria, precio, nombre, extras in SELECCION:
        try:
            pagina = bajar(SITIO + ruta).decode('utf-8')
        except Exception as error:  # una ficha caída no detiene el resto
            print(f'  ! {codigo}: {error}', file=sys.stderr)
            continue
        descripcion, secciones, especificaciones, principal, galeria = analizar(pagina)
        if not principal:
            print(f'  ! {codigo}: sin imagen principal, se omite', file=sys.stderr)
            continue
        guardar_webp(bajar(principal), CARPETA / 'imagenes' / f'{codigo}.webp', 1200, 86, transparente=True)
        fotos = []
        for i, url in enumerate(galeria, start=1):
            try:
                guardar_webp(bajar(url), CARPETA / 'imagenes' / f'{codigo}-{i}.webp', 1600, 78, transparente=False)
                fotos.append(f'{codigo}-{i}.webp')
            except Exception as error:
                print(f'  ! {codigo} foto {i}: {error}', file=sys.stderr)
            time.sleep(0.3)
        cuerpo = '\n\n'.join(f'{t}: {d}' for t, d in secciones[:3])
        catalogo.append({
            'codigo': codigo, 'nombre': nombre, 'categoria': categoria, 'precio': precio,
            'modelo': codigo_modelo(nombre),
            'descripcion': f'{descripcion}\n\n{cuerpo}'.strip(),
            'especificaciones': especificaciones[:14],
            'imagen': f'{codigo}.webp', 'galeria': fotos, 'fuente': SITIO + ruta, **extras,
        })
        print(f'  ok {codigo}: {len(especificaciones)} especificaciones, {len(fotos)} fotos')
        time.sleep(0.6)
    guardar(catalogo)


def codigo_modelo(nombre):
    """Código de modelo dentro del nombre (M999, K552, GC-PS010…)."""
    encontrado = re.search(r'\b([A-Z]{1,4}-?[A-Z]{0,2}\d{3,4}[A-Z]{0,3})\b', nombre)
    return encontrado.group(1) if encontrado else ''


def aplicar_seleccion(catalogo):
    """Nombres, precios, categorías y extras desde SELECCION, más las correcciones de datos."""
    por_codigo = {codigo: (categoria, precio, nombre, extras) for _, codigo, categoria, precio, nombre, extras in SELECCION}
    for producto in catalogo:
        categoria, precio, nombre, extras = por_codigo[producto['codigo']]
        for clave in ('destacado', 'preventa_dias'):
            producto.pop(clave, None)
        producto.update(categoria=categoria, precio=precio, nombre=nombre, modelo=codigo_modelo(nombre), **extras)
        etiquetas = ETIQUETAS_CORREGIDAS.get(producto['codigo'])
        if etiquetas:
            producto['especificaciones'] = [{'nombre': n, 'valor': e['valor']} for n, e in zip(etiquetas, producto['especificaciones'])]
        for especificacion in producto['especificaciones']:
            valor = especificacion['valor']
            especificacion['valor'] = valor[:1].upper() + valor[1:]
    return catalogo


def guardar(catalogo):
    catalogo = aplicar_seleccion(catalogo)
    (CARPETA / 'catalogo.json').write_text(json.dumps(catalogo, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'{len(catalogo)} productos guardados en catalogo.json')


if __name__ == '__main__':
    if '--solo-datos' in sys.argv:
        # Reaplica nombres/precios/correcciones sin volver a descargar nada
        guardar(json.loads((CARPETA / 'catalogo.json').read_text(encoding='utf-8')))
    else:
        main()
