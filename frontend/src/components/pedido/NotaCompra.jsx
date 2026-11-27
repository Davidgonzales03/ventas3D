import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { AnimatePresence, motion } from 'motion/react'
import { FileText, Printer, X } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'

import logo from '@/assets/marca/logo-fondo-claro.png'
import Boton from '@/components/ui/Boton'
import { DEPARTAMENTOS } from '@/utilidades/catalogo'
import { HORARIO_ENTREGA, TIPO_ENTREGA } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'
import { montoEnLetras } from '@/utilidades/numeroALetras'

const CAMPOS_ENVIO = `
  tipoEntrega nombreReceptor telefonoReceptor departamentoEnvio ciudadEnvio direccionEnvio referencia horarioPreferido ciReceptor
  terminal { id nombre ciudad direccion } flota { id nombre telefono }
`
const CAMPOS_CLIENTE = `cliente { id nombre apellido ci celular correo }`
const CAMPOS_PAGOS = `pagos { id estado metodo monto fechaPago referenciaExterna observacion }`
const NOTA_PEDIDO = gql`
  query NotaPedido($id: ID!) {
    tiendaPrincipal { nombre ubicacion }
    miPedido(id: $id) {
      id codigo fechaVenta montoSubtotal costoEnvio montoTotal metodoPago estadoPago ${CAMPOS_CLIENTE} ${CAMPOS_PAGOS}
      detalles { id cantidad precioUnitario producto { id nombre codigo } }
      entrega { id ${CAMPOS_ENVIO} }
    }
  }
`
const NOTA_PREVENTA = gql`
  query NotaPreventa($id: ID!) {
    tiendaPrincipal { nombre ubicacion }
    miPreventa(id: $id) {
      id codigo fechaReserva fechaEstimada estado montoSubtotal costoEnvio montoTotal metodoPago ${CAMPOS_CLIENTE} ${CAMPOS_PAGOS} ${CAMPOS_ENVIO}
      detalles { id cantidad precioUnitario producto { id nombre codigo } }
    }
  }
`

const fecha = (iso) => new Date(iso).toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Una línea por producto (un pedido puede salir de varios almacenes del mismo producto). */
function agrupar(detalles) {
  const lineas = new Map()
  for (const d of detalles) {
    const actual = lineas.get(d.producto.id) ?? { ...d, cantidad: 0 }
    actual.cantidad += d.cantidad
    lineas.set(d.producto.id, actual)
  }
  return [...lineas.values()]
}

function lugarDeEntrega(e) {
  if (e.tipoEntrega === 'ENVIO_DEPARTAMENTAL' && e.terminal) {
    return `${e.terminal.nombre} (${e.terminal.ciudad}, ${DEPARTAMENTOS[e.departamentoEnvio]}) · por ${e.flota?.nombre ?? '—'} · recoge con CI ${e.ciReceptor}`
  }
  if (e.tipoEntrega === 'DOMICILIO_CIUDAD') {
    return `${e.direccionEnvio}${e.referencia ? ` (${e.referencia})` : ''} · ${HORARIO_ENTREGA[e.horarioPreferido] ?? ''}`
  }
  return e.direccionEnvio
}

/** La hoja de la nota: colores fijos (papel blanco) para verse igual en pantalla y al imprimir. */
function Hoja({ doc, tienda, esPreventa }) {
  const cliente = doc.cliente
  const entrega = esPreventa ? doc : doc.entrega
  const pago = doc.pagos.find((p) => p.estado === 'VERIFICADO')
  const pagado = esPreventa ? doc.estado !== 'PENDIENTE_PAGO' && doc.estado !== 'CANCELADA' : doc.estadoPago === 'PAGADO'
  const forma = pago?.observacion?.match(/\((.+)\)\s*$/)?.[1]

  return (
    <article className="relative mx-auto w-full max-w-[760px] bg-white p-6 text-[13px] leading-relaxed text-neutral-800 [print-color-adjust:exact] sm:p-10">
      <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-[#e3141c] pb-5">
        <div className="flex items-center gap-3">
          <img src={logo} alt="EMSERTEC" className="h-14 w-auto" />
          <div>
            <p className="font-display text-xl font-black tracking-wider text-neutral-900">EMSER<span className="text-[#e3141c]">TEC</span></p>
            <p className="text-xs text-neutral-500">{tienda?.nombre ?? 'Tienda Central'}</p>
            <p className="text-xs text-neutral-500">{tienda?.ubicacion ?? 'Santa Cruz de la Sierra'} · Bolivia</p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-display text-lg font-black uppercase text-neutral-900">{esPreventa ? 'Nota de reserva' : 'Nota de compra'}</p>
          <p className="font-display text-base font-bold text-[#e3141c]">N.º {doc.codigo}</p>
          <p className="text-xs text-neutral-500">Fecha: {fecha(esPreventa ? doc.fechaReserva : doc.fechaVenta)}</p>
        </div>
      </header>

      <section className="grid gap-x-8 gap-y-1 border-b border-neutral-200 py-4 sm:grid-cols-2">
        <p><span className="text-neutral-500">Cliente:</span> <b className="text-neutral-900">{cliente.nombre} {cliente.apellido}</b></p>
        <p><span className="text-neutral-500">CI:</span> {cliente.ci || '—'}</p>
        <p><span className="text-neutral-500">Correo:</span> {cliente.correo}</p>
        <p><span className="text-neutral-500">Celular:</span> {cliente.celular || '—'}</p>
      </section>

      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr className="bg-neutral-900 text-left text-[11px] uppercase tracking-wider text-white">
            <th className="px-3 py-2 text-center">Cant.</th>
            <th className="px-3 py-2">Descripción</th>
            <th className="px-3 py-2 text-right">P. unitario</th>
            <th className="px-3 py-2 text-right">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          {agrupar(doc.detalles).map((d) => (
            <tr key={d.producto.id} className="border-b border-neutral-200">
              <td className="px-3 py-2 text-center">{d.cantidad}</td>
              <td className="px-3 py-2"><span className="text-neutral-900">{d.producto.nombre}</span><span className="block text-[11px] text-neutral-500">Cód. {d.producto.codigo}</span></td>
              <td className="px-3 py-2 text-right tabular-nums">{formatoBs(d.precioUnitario)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatoBs(Number(d.precioUnitario) * d.cantidad)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-6">
        <p className="max-w-sm text-xs text-neutral-600"><span className="font-bold text-neutral-800">Son:</span> {montoEnLetras(doc.montoTotal)}</p>
        <dl className="min-w-56 space-y-1">
          <div className="flex justify-between gap-6"><dt className="text-neutral-500">Subtotal</dt><dd className="tabular-nums">{formatoBs(doc.montoSubtotal)}</dd></div>
          <div className="flex justify-between gap-6"><dt className="text-neutral-500">Envío</dt><dd className="tabular-nums">{Number(doc.costoEnvio) ? formatoBs(doc.costoEnvio) : 'Gratis'}</dd></div>
          <div className="flex justify-between gap-6 border-t-2 border-neutral-900 pt-1 font-display text-base font-black text-neutral-900"><dt>TOTAL</dt><dd className="tabular-nums">{formatoBs(doc.montoTotal)}</dd></div>
        </dl>
      </div>

      <section className="mt-6 grid gap-4 border-t border-neutral-200 pt-4 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-widest text-neutral-500">Pago</p>
          <p>{doc.metodoPago === 'QR' ? `QR en línea (Libélula${forma ? ` · ${forma}` : ''})` : 'Efectivo'}</p>
          {pago?.referenciaExterna && <p className="text-xs text-neutral-500">Transacción: {pago.referenciaExterna}</p>}
          {pago && <p className="text-xs text-neutral-500">Pagado el {fecha(pago.fechaPago)}</p>}
        </div>
        {entrega && (
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-widest text-neutral-500">Entrega</p>
            <p>{TIPO_ENTREGA[entrega.tipoEntrega]}</p>
            <p className="text-xs text-neutral-500">{lugarDeEntrega(entrega)}</p>
            <p className="text-xs text-neutral-500">Recibe: {entrega.nombreReceptor} · {entrega.telefonoReceptor}</p>
            {esPreventa && doc.fechaEstimada && <p className="text-xs text-neutral-500">Llegada estimada del producto: {new Date(`${doc.fechaEstimada}T00:00:00`).toLocaleDateString('es-BO')}</p>}
          </div>
        )}
      </section>

      {pagado && (
        <span aria-hidden className="pointer-events-none absolute top-28 right-6 -rotate-12 sm:top-32 sm:right-10 border-4 border-emerald-600 px-4 py-1 font-display text-3xl font-black tracking-widest text-emerald-600 opacity-25">
          PAGADO
        </span>
      )}

      <footer className="mt-8 border-t border-dashed border-neutral-300 pt-4 text-center text-xs text-neutral-500">
        <p className="font-bold text-neutral-700">¡Gracias por tu compra!</p>
        <p>Conserva esta nota para cualquier consulta o garantía. Documento sin valor fiscal.</p>
      </footer>
    </article>
  )
}

/**
 * Nota de compra de un pedido o una reserva pagada: vista previa en la página y botón para imprimirla
 * (o guardarla en PDF desde el diálogo de impresión). Al imprimir solo sale la hoja.
 */
export default function NotaCompra({ ventaId, preventaId }) {
  const esPreventa = Boolean(preventaId)
  const { data, loading } = useQuery(esPreventa ? NOTA_PREVENTA : NOTA_PEDIDO, { variables: { id: ventaId ?? preventaId }, fetchPolicy: 'network-only' })
  const doc = esPreventa ? data?.miPreventa : data?.miPedido

  if (loading || !doc) return <div className="mx-auto h-[520px] w-full max-w-[760px] animate-pulse bg-white/10" />

  return (
    <div className="space-y-4">
      <motion.div initial={{ opacity: 0, y: 40, rotateX: 12 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }} className="shadow-[0_30px_80px_-20px_rgb(0_0_0/0.8)]">
        <Hoja doc={doc} tienda={data.tiendaPrincipal} esPreventa={esPreventa} />
      </motion.div>
      <div className="flex justify-center">
        <Boton tamano="lg" onClick={() => window.print()}><Printer className="size-5" /> Imprimir nota</Boton>
      </div>
      {createPortal(<div className="nota-impresion"><Hoja doc={doc} tienda={data.tiendaPrincipal} esPreventa={esPreventa} /></div>, document.body)}
    </div>
  )
}

/** Botón "Nota de compra" que abre la nota en una ventana a pantalla completa (para verla o imprimirla). */
export function BotonNota({ ventaId, preventaId, className = '' }) {
  const [abierta, setAbierta] = useState(false)
  return (
    <>
      <Boton variante="contorno" className={className} onClick={() => setAbierta(true)}><FileText className="size-4" /> Nota de compra</Boton>
      {createPortal(
        <AnimatePresence>
          {abierta && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-lenis-prevent className="fixed inset-0 z-[90] overflow-y-auto bg-black/85 px-4 py-10 backdrop-blur-sm">
              <button onClick={() => setAbierta(false)} aria-label="Cerrar" className="fixed top-4 right-4 z-10 grid size-11 cursor-pointer place-items-center rounded-full bg-negro-800 text-white hover:bg-rojo-500"><X className="size-5" /></button>
              <NotaCompra ventaId={ventaId} preventaId={preventaId} />
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
