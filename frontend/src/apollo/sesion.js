// Tokens JWT de la sesión (access + refresh) guardados en localStorage.

const CLAVE = 'emsertec.sesion'
const oyentes = new Set()

function leer() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE)) ?? {}
  } catch {
    return {}
  }
}

let sesion = leer()

function notificar() {
  oyentes.forEach((oyente) => oyente(sesion))
}

export function obtenerSesion() {
  return sesion
}

export function guardarSesion({ access, refresh }) {
  sesion = { access, refresh }
  try {
    localStorage.setItem(CLAVE, JSON.stringify(sesion))
  } catch {
    /* modo privado o almacenamiento bloqueado: la sesión vive solo en memoria */
  }
  notificar()
}

export function borrarSesion() {
  sesion = {}
  try {
    localStorage.removeItem(CLAVE)
  } catch {
    /* sin almacenamiento disponible */
  }
  notificar()
}

export function suscribirSesion(oyente) {
  oyentes.add(oyente)
  return () => oyentes.delete(oyente)
}

/** true si el token vence dentro de `margenSegundos` (o no se puede leer). */
export function expiraPronto(token, margenSegundos = 60) {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp } = JSON.parse(atob(base64))
    return exp * 1000 - Date.now() < margenSegundos * 1000
  } catch {
    return true
  }
}
