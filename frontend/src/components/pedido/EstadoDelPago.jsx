import { motion } from 'motion/react'
import { Hourglass, Wallet } from 'lucide-react'

import PagoQR from '@/components/pago/PagoQR'
import { formatoBs } from '@/utilidades/formato'

/**
 * Qué debe hacer el cliente con el pago de un pedido o preventa pendiente:
 * pagar por QR, esperar la revisión del comprobante o pagar en efectivo.
 */
export default function EstadoDelPago({ documento, ventaId, preventaId, alEnviar, textoEfectivo }) {
  const enRevision = documento.pagos.some((p) => p.estado === 'PENDIENTE')
  const rechazo = documento.pagos.find((p) => p.estado === 'RECHAZADO')

  if (documento.metodoPago === 'EFECTIVO') {
    return (
      <div className="flex gap-4 border border-white/10 bg-negro-900 p-5">
        <Wallet className="size-8 shrink-0 text-rojo-400" />
        <div>
          <p className="font-display font-bold uppercase">Pago en efectivo</p>
          <p className="text-sm text-texto-suave">Pagarás <b className="text-white">{formatoBs(documento.montoTotal)}</b> {textoEfectivo}.</p>
        </div>
      </div>
    )
  }

  if (enRevision) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex items-center gap-4 border border-amber-400/30 bg-amber-400/5 p-5">
        <motion.span animate={{ rotate: [0, 180, 180, 360] }} transition={{ duration: 2.4, repeat: Infinity, times: [0, 0.4, 0.6, 1] }}>
          <Hourglass className="size-9 text-amber-300" />
        </motion.span>
        <div>
          <p className="font-display font-bold uppercase text-amber-200">Comprobante en revisión</p>
          <p className="text-sm text-texto-suave">Lo estamos verificando. Esta página se actualiza sola cuando confirmemos el pago.</p>
        </div>
      </motion.div>
    )
  }

  return (
    <div className="space-y-3">
      {rechazo && (
        <p className="border-l-4 border-rojo-500 bg-rojo-900/30 p-3 text-sm text-rojo-200">
          Tu comprobante anterior fue rechazado: <b>{rechazo.observacion}</b>. Puedes enviar otro.
        </p>
      )}
      <PagoQR codigo={documento.codigo} monto={documento.montoTotal} limite={documento.fechaLimitePago} ventaId={ventaId} preventaId={preventaId} alEnviar={alEnviar} />
    </div>
  )
}
