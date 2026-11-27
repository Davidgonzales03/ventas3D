import { ApolloClient, ApolloLink, InMemoryCache } from '@apollo/client'
import { SetContextLink } from '@apollo/client/link/context'
import UploadHttpLink from 'apollo-upload-client/UploadHttpLink.mjs'

import { borrarSesion, expiraPronto, guardarSesion, obtenerSesion } from './sesion'

const URL_GRAPHQL = '/graphql/'

const REFRESCAR = `mutation Refrescar($refresh: String!) {
  refrescarToken(refresh: $refresh) { access refresh }
}`

let refrescoEnCurso = null

/** Devuelve un access token vigente; si está por vencer, lo renueva una sola vez aunque haya varias peticiones. */
async function tokenVigente() {
  const { access, refresh } = obtenerSesion()
  if (!access) return null
  if (!expiraPronto(access)) return access
  if (!refresh || expiraPronto(refresh, 0)) {
    borrarSesion()
    return null
  }
  refrescoEnCurso ??= fetch(URL_GRAPHQL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: REFRESCAR, variables: { refresh } }),
  })
    .then((respuesta) => respuesta.json())
    .then(({ data }) => {
      if (data?.refrescarToken) {
        guardarSesion(data.refrescarToken)
        return data.refrescarToken.access
      }
      borrarSesion() // refresh inválido (p. ej. cambió la contraseña)
      return null
    })
    .catch(() => access) // sin red: se intenta con el token actual
    .finally(() => {
      refrescoEnCurso = null
    })
  return refrescoEnCurso
}

const autenticacion = new SetContextLink(async (contexto) => {
  const token = await tokenVigente()
  if (!token) return {}
  return { headers: { ...contexto.headers, Authorization: `Bearer ${token}` } }
})

// UploadHttpLink envía multipart cuando las variables llevan File/Blob (imágenes, GLB, comprobantes)
const http = new UploadHttpLink({ uri: URL_GRAPHQL })

export const clienteApollo = new ApolloClient({
  link: ApolloLink.from([autenticacion, http]),
  cache: new InMemoryCache(),
})
