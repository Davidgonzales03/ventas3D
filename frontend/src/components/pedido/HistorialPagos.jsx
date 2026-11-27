import { FileText } from 'lucide-react'

import Insignia from '@/components/ui/Insignia'
import { ESTADO_PAGO, fechaHora, METODO_PAGO } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

/** Pagos de un pedido o preventa, del más reciente al más antiguo (incluye el motivo de un rechazo). */
export default function HistorialPagos({ pagos }) {
  if (!pagos.length) return <p className="text-sm text-texto-tenue">Todavía no hay pagos registrados.</p>
  return (
    <ul className="divide-y divide-white/5">
      {pagos.map((pago) => (
        <li key={pago.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div>
            <p className="text-sm font-bold">{METODO_PAGO[pago.metodo]} · {formatoBs(pago.monto)}</p>
            <p className="text-xs text-texto-tenue">{fechaHora(pago.fechaPago)}</p>
            {pago.estado === 'RECHAZADO' && pago.observacion && <p className="mt-1 text-xs text-rojo-300">Motivo: {pago.observacion}</p>}
          </div>
          <div className="flex items-center gap-3">
            {pago.comprobanteUrl && (
              <a href={pago.comprobanteUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-texto-suave hover:text-white"><FileText className="size-4" /> Comprobante</a>
            )}
            <Insignia estado={ESTADO_PAGO[pago.estado]} pulso={pago.estado === 'PENDIENTE'} />
          </div>
        </li>
      ))}
    </ul>
  )
}
