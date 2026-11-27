import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { useAuth } from '@/auth/contexto'
import AccionesEntrega from '@/components/panel/AccionesEntrega'
import InfoEntrega from '@/components/panel/InfoEntrega'
import Seccion from '@/components/panel/Seccion'
import { CAMPOS_ENTREGA } from '@/panel/campos'
import { METODO_PAGO } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const ENTREGA = gql`query Entrega($id: ID!) { entrega(id: $id) { ${CAMPOS_ENTREGA} } }`

export default function Entrega() {
  const { id } = useParams()
  const { tienePermiso } = useAuth()
  const { data, loading, refetch } = useQuery(ENTREGA, { variables: { id }, fetchPolicy: 'cache-and-network' })
  const entrega = data?.entrega

  if (loading && !entrega) return <div className="h-96 animate-pulse bg-negro-850" />
  if (!entrega) return <p className="text-texto-suave">La entrega no existe o no está asignada a ti.</p>

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/panel/entregas" className="inline-flex items-center gap-2 text-sm text-texto-suave hover:text-white"><ArrowLeft className="size-4" /> Entregas</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <motion.h1 initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} className="text-3xl uppercase">Entrega {entrega.codigoVenta}</motion.h1>
          <p className="mt-1 text-sm text-texto-tenue">
            {METODO_PAGO[entrega.metodoPago]}
            {Number(entrega.montoACobrar) > 0 && <> · <b className="text-amber-300">cobrar {formatoBs(entrega.montoACobrar)}</b></>}
          </p>
        </div>
        {tienePermiso('ventas.view_notaventa') && (
          <Link to={`/panel/pedidos/${entrega.ventaId}`} className="flex items-center gap-1 text-sm font-semibold text-rojo-300 hover:underline">Ver pedido <ArrowUpRight className="size-4" /></Link>
        )}
      </div>
      <AccionesEntrega entrega={entrega} alCambiar={() => refetch()} />
      <Seccion titulo="Detalle"><InfoEntrega entrega={entrega} /></Seccion>
    </div>
  )
}
