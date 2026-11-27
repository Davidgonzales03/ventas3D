import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { CalendarClock, ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import emblema from '@/assets/marca/emblema.webp'
import { Escalonado, ItemEscalonado } from '@/components/animacion/Aparecer'
import Insignia from '@/components/ui/Insignia'
import ListaVacia from '@/components/ui/ListaVacia'
import { ESTADO_PREVENTA, fechaCorta } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const MIS_PREVENTAS = gql`
  query MisPreventas {
    misPreventas(pagination: { limit: 50 }) {
      results { id codigo fechaReserva fechaEstimada estado montoTotal detalles { id cantidad producto { id nombre imagenUrl } } }
    }
  }
`

export default function MisPreventas() {
  const { data, loading } = useQuery(MIS_PREVENTAS, { fetchPolicy: 'cache-and-network' })
  const preventas = data?.misPreventas.results ?? []

  if (loading && !data) return <div className="space-y-3">{[1, 2].map((i) => <div key={i} className="h-28 animate-pulse bg-negro-850" />)}</div>
  if (preventas.length === 0) return <ListaVacia icono={CalendarClock} titulo="No tienes reservas" texto="Reserva un lanzamiento desde la sección Preventas y síguelo aquí." />

  return (
    <Escalonado className="space-y-3" intervalo={0.06}>
      {preventas.map((preventa) => {
        const producto = preventa.detalles[0]?.producto
        return (
          <ItemEscalonado key={preventa.id}>
            <Link to={`/mi-cuenta/preventas/${preventa.id}`} className="group corte-diagonal flex flex-wrap items-center gap-4 border border-white/5 bg-negro-850 p-4 transition-all hover:-translate-y-0.5 hover:border-rojo-500/50 sm:flex-nowrap sm:p-5">
              <img src={producto?.imagenUrl || emblema} alt="" className={`size-14 bg-negro-800 ${producto?.imagenUrl ? 'object-cover' : 'object-contain p-2 opacity-40'}`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-black">{preventa.codigo}</span>
                  <Insignia estado={ESTADO_PREVENTA[preventa.estado]} pulso={preventa.estado === 'PENDIENTE_PAGO'} />
                </div>
                <p className="mt-1 truncate text-sm text-texto-suave">{producto?.nombre} · {preventa.detalles[0]?.cantidad} u.</p>
                <p className="mt-0.5 text-xs text-texto-tenue">Reservada el {fechaCorta(preventa.fechaReserva)}{preventa.fechaEstimada && ` · llega aprox. ${fechaCorta(`${preventa.fechaEstimada}T00:00:00`)}`}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-display text-xl font-black">{formatoBs(preventa.montoTotal)}</span>
                <ChevronRight className="size-5 text-texto-tenue transition-transform group-hover:translate-x-1 group-hover:text-rojo-400" />
              </div>
            </Link>
          </ItemEscalonado>
        )
      })}
    </Escalonado>
  )
}
