import { CombinedGraphQLErrors } from '@apollo/client'

/** Mensaje legible para el usuario a partir de un error de Apollo (los del backend ya vienen en español). */
export function mensajeError(error) {
  if (CombinedGraphQLErrors.is(error)) {
    return error.errors[0]?.message ?? 'Ocurrió un error inesperado.'
  }
  if (error?.name === 'TypeError' || error?.name === 'ServerError') {
    return 'No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.'
  }
  return error?.message || 'Ocurrió un error inesperado.'
}
