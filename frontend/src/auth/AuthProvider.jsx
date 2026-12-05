import { gql } from '@apollo/client'
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { borrarSesion, guardarSesion, obtenerSesion, suscribirSesion } from '@/apollo/sesion'

import { AuthContext, CAMPOS_USUARIO, ME } from './contexto'

const LOGIN = gql`
  mutation Login($identificador: String!, $password: String!) {
    login(identificador: $identificador, password: $password) { access refresh usuario { ${CAMPOS_USUARIO} } }
  }
`

const REGISTRO = gql`
  mutation Registro($datos: RegistroClienteInput!) {
    registrarCliente(datos: $datos) { access refresh usuario { ${CAMPOS_USUARIO} } }
  }
`

const RESTABLECER = gql`
  mutation RestablecerPassword($uid: String!, $token: String!, $nueva: String!) {
    restablecerPassword(uid: $uid, token: $token, nueva: $nueva) { access refresh usuario { ${CAMPOS_USUARIO} } }
  }
`

export function AuthProvider({ children }) {
  const cliente = useApolloClient()
  const [conSesion, setConSesion] = useState(() => Boolean(obtenerSesion().access))
  const { data, loading } = useQuery(ME, { skip: !conSesion })
  const [ejecutarLogin] = useMutation(LOGIN)
  const [ejecutarRegistro] = useMutation(REGISTRO)
  const [ejecutarRestablecer] = useMutation(RESTABLECER)

  // Si la sesión se borra desde otro lado (refresh inválido), la interfaz se entera
  useEffect(() => suscribirSesion((s) => setConSesion(Boolean(s.access))), [])

  const entrar = useCallback(
    async (resultado) => {
      guardarSesion(resultado)
      cliente.writeQuery({ query: ME, data: { me: resultado.usuario } })
      return resultado.usuario
    },
    [cliente],
  )

  const iniciarSesion = useCallback(
    async (identificador, password) => {
      const { data: respuesta } = await ejecutarLogin({ variables: { identificador, password } })
      return entrar(respuesta.login)
    },
    [ejecutarLogin, entrar],
  )

  const registrarse = useCallback(
    async (datos) => {
      const { data: respuesta } = await ejecutarRegistro({ variables: { datos } })
      return entrar(respuesta.registrarCliente)
    },
    [ejecutarRegistro, entrar],
  )

  // Contraseña nueva desde el enlace del correo: queda con la sesión iniciada
  const restablecerPassword = useCallback(
    async (uid, token, nueva) => {
      const { data: respuesta } = await ejecutarRestablecer({ variables: { uid, token, nueva } })
      return entrar(respuesta.restablecerPassword)
    },
    [ejecutarRestablecer, entrar],
  )

  const cerrarSesion = useCallback(async () => {
    borrarSesion()
    await cliente.clearStore()
  }, [cliente])

  const usuario = conSesion ? (data?.me ?? null) : null

  const valor = useMemo(
    () => ({
      usuario,
      cargando: conSesion && loading,
      iniciarSesion,
      registrarse,
      restablecerPassword,
      cerrarSesion,
      // `permiso` puede ser una lista: alcanza con tener cualquiera de ellos
      tienePermiso: (permiso) => Boolean(usuario?.esAdministrador || [].concat(permiso).some((p) => usuario?.permisos?.includes(p))),
    }),
    [usuario, conSesion, loading, iniciarSesion, registrarse, restablecerPassword, cerrarSesion],
  )

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
