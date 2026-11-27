// Validaciones del lado del cliente (el backend vuelve a validar todo).

export const esCorreo = (valor) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(valor.trim())

// Celulares de Bolivia: 8 dígitos que empiezan con 6 o 7
export const esCelular = (valor) => /^[67]\d{7}$/.test(valor.replace(/\s/g, ''))

/** Puntaje 0-4 y etiqueta para el medidor de contraseña. */
export function fuerzaPassword(password) {
  if (!password) return { puntaje: 0, etiqueta: '' }
  let puntaje = 0
  if (password.length >= 8) puntaje++
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) puntaje++
  if (/\d/.test(password)) puntaje++
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) puntaje++
  if (password.length < 8) puntaje = Math.min(puntaje, 1)
  return { puntaje, etiqueta: ['Muy débil', 'Débil', 'Aceptable', 'Fuerte', 'Muy fuerte'][puntaje] }
}

/** Evita redirecciones abiertas: solo rutas internas ("/algo", nunca "//otro-sitio.com"). */
export function rutaSegura(ruta) {
  return typeof ruta === 'string' && ruta.startsWith('/') && !ruta.startsWith('//') ? ruta : null
}
