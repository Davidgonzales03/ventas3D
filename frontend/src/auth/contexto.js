import { gql } from '@apollo/client'
import { createContext, useContext } from 'react'

import { rutaSegura } from '@/utilidades/validacion'

export const CAMPOS_USUARIO = `
  id username nombreCompleto correo esPersonal esAdministrador permisos roles { id nombre }
  cliente { id nombre apellido ci celular departamento ciudad direccion latitud longitud }
`

export const ME = gql`query Me { me { ${CAMPOS_USUARIO} } }`

export const AuthContext = createContext(null)

/** A dónde va un usuario al iniciar sesión: la página que pidió, o su inicio según el tipo de cuenta. */
export function destinoTrasIngreso(usuario, siguiente) {
  return rutaSegura(siguiente) ?? (usuario.esPersonal ? '/panel' : '/')
}

/** { usuario, cargando, iniciarSesion, registrarse, restablecerPassword, cerrarSesion, tienePermiso } */
export function useAuth() {
  const contexto = useContext(AuthContext)
  if (!contexto) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return contexto
}
