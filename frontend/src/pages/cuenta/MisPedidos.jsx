import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { ChevronRight, PackageOpen } from 'lucide-react'
import { Link } from 'react-router'

import emblema from '@/assets/marca/emblema.webp'
import { Escalonado, ItemEscalonado } from '@/components/animacion/Aparecer'
import Insignia from '@/components/ui/Insignia'
import ListaVacia from '@/components/ui/ListaVacia'
import { ESTADO_VENTA, fechaCorta, METODO_PAGO, TIPO_ENTREGA } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const MIS_PEDIDOS = gql`
  query MisPedidos {
    misPedidos(pagination: { limit: 50 }) {
      totalCount
      results {
        id codigo fechaVenta estado estadoPago metodoPago montoTotal
        entrega { id tipoEntrega }
        detalles { id cantidad producto { id nombre imagenUrl } }
      }
    }
  }
`

export default function MisPedidos() {
  const { data, loading } = useQuery(MIS_PEDIDOS, { fetchPolicy: 'cache-and-network' })
  const pedidos = data?.misPedidos.results ?? []

  if (loading && !data) return <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse bg-negro-850" />)}</div>
  if (pedidos.length === 0) return <ListaVacia icono={PackageOpen} titulo="Aún no tienes pedidos" texto="Cuando compres, aquí verás el estado y el seguimiento de cada pedido." />

  return (
    <Escalonado className="space-y-3" intervalo={0.06}>
      {pedidos.map((pedido) => {
        const productos = pedido.detalles.map((d) => d.producto)
        const unidades = pedido.detalles.reduce((t, d) => t + d.cantidad, 0)
        return (
          <ItemEscalonado key={pedido.id}>
            <Link to={`/mi-cuenta/pedidos/${pedido.id}`} className="group corte-diagonal flex flex-wrap items-center gap-4 border border-white/5 bg-negro-850 p-4 transition-all hover:-translate-y-0.5 hover:border-rojo-500/50 sm:flex-nowrap sm:p-5">
              <div className="flex -space-x-3">
                {productos.slice(0, 3).map((p, i) => (
                  <img key={`${p.id}-${i}`} src={p.imagenUrl || emblema} alt="" className="size-14 border-2 border-negro-850 bg-negro-800 object-cover transition-transform group-hover:translate-x-1" style={{ zIndex: 3 - i }} />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-black">{pedido.codigo}</span>
                  <Insignia estado={ESTADO_VENTA[pedido.estado]} pulso={pedido.estado === 'PENDIENTE'} />
                </div>
                <p className="mt-1 truncate text-sm text-texto-suave">{productos[0]?.nombre}{productos.length > 1 && ` y ${productos.length - 1} más`} · {unidades} u.</p>
                <p className="mt-0.5 text-xs text-texto-tenue">{fechaCorta(pedido.fechaVenta)} · {TIPO_ENTREGA[pedido.entrega?.tipoEntrega]} · {METODO_PAGO[pedido.metodoPago]}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-display text-xl font-black">{formatoBs(pedido.montoTotal)}</span>
                <ChevronRight className="size-5 text-texto-tenue transition-transform group-hover:translate-x-1 group-hover:text-rojo-400" />
              </div>
            </Link>
          </ItemEscalonado>
        )
      })}
    </Escalonado>
  )
}
