import { Navigate, useLocation, useSearchParams } from 'react-router'

import PantallaCarga from '@/components/ui/PantallaCarga'

import { destinoTrasIngreso, useAuth } from './contexto'

/**
 * Protege una ruta. tipo="cliente": solo cuentas de cliente. tipo="personal": solo personal de la tienda.
 * Sin sesión, manda a /ingresar y luego vuelve a la página original.
 */
export function RequiereSesion({ tipo, children }) {
  const { usuario, cargando } = useAuth()
  const { pathname, search } = useLocation()

  if (cargando) return <PantallaCarga texto="Verificando sesión" />
  if (!usuario) return <Navigate to={`/ingresar?siguiente=${encodeURIComponent(pathname + search)}`} replace />
  if (tipo === 'personal' && !usuario.esPersonal) return <Navigate to="/" replace />
  if (tipo === 'cliente' && !usuario.cliente) return <Navigate to={usuario.esPersonal ? '/panel' : '/'} replace />
  return children
}

/** Para /ingresar y /registro: si ya hay sesión, no tiene sentido mostrarlas. */
export function SoloInvitados({ children }) {
  const { usuario, cargando } = useAuth()
  const [parametros] = useSearchParams()

  if (cargando) return <PantallaCarga />
  if (usuario) return <Navigate to={destinoTrasIngreso(usuario, parametros.get('siguiente'))} replace />
  return children
}
