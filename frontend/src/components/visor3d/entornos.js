// Iluminaciones HDR guardadas en /public/hdri (CC0, Poly Haven): los visores funcionan sin internet.
// Las claves son los nombres del enum GraphQL EntornoVisor (llegan en mayúsculas).
export const HDRI = {
  STUDIO: 'studio_small_03_1k',
  CITY: 'potsdamer_platz_1k',
  WAREHOUSE: 'empty_warehouse_01_1k',
  APARTMENT: 'lebombo_1k',
  LOBBY: 'st_fagans_interior_1k',
  NIGHT: 'dikhololo_night_1k',
  SUNSET: 'venice_sunset_1k',
}

/** Ruta del .hdr de un entorno (estudio si no se reconoce). */
export const urlEntorno = (entorno) => `/hdri/${HDRI[entorno] ?? HDRI.STUDIO}.hdr`

// Decodificadores de modelos comprimidos, también locales
export const DECODIFICADOR_DRACO = '/draco/'
export const DECODIFICADOR_MESHOPT = '/meshopt/meshopt_decoder.js'
