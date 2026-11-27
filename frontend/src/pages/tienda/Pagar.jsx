import { gql } from '@apollo/client'
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowRight, CheckCircle2, CreditCard, ExternalLink, Lock, PackageCheck, QrCode, RefreshCw, ShieldAlert, ShieldCheck, Smartphone, TimerOff,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'

import { vaciarCarrito } from '@/carrito/carrito'
import EncabezadoPagina from '@/components/layout/EncabezadoPagina'
import NotaCompra from '@/components/pedido/NotaCompra'
import Boton from '@/components/ui/Boton'
import NoEncontrado from '@/pages/NoEncontrado'
import { formatoBs } from '@/utilidades/formato'

const CAMPOS_COMPRA = `
  id estado esPreventa montoSubtotal costoEnvio montoTotal observacion creadoEn ventaId preventaId
  lineas { productoId concepto cantidad precioUnitario subtotal }
  deuda { id estado urlQr urlPasarela formaPago }
`
const MI_COMPRA = gql`query MiCompra($id: ID!) { miCompra(id: $id) { ${CAMPOS_COMPRA} } }`
const VERIFICAR = gql`mutation VerificarCompra($id: ID!) { verificarCompra(id: $id) { ${CAMPOS_COMPRA} } }`

const CADA_CUANTO = 5000 // ms entre consultas a Libélula

function QR({ compra }) {
  const { deuda } = compra
  return (
    <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="corte-diagonal border border-rojo-500/40 bg-gradient-to-br from-rojo-900/30 to-negro-900 p-5 sm:p-7">
      <h2 className="flex items-center gap-2 text-xl uppercase"><QrCode className="size-6 text-rojo-400" /> Escanea y paga</h2>
      <div className="mt-6 grid gap-6 sm:grid-cols-[auto_1fr] sm:items-center">
        <motion.div initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} className="relative mx-auto bg-white p-3 shadow-brillo-fuerte">
          {deuda.urlQr
            ? <img src={deuda.urlQr} alt="QR para pagar" className="size-56 sm:size-64" />
            : <div className="grid size-56 place-items-center text-center text-xs text-neutral-500 sm:size-64">Paga desde la pasarela</div>}
          {deuda.urlQr && <motion.span aria-hidden className="absolute inset-x-3 h-0.5 bg-rojo-500 shadow-brillo" animate={{ top: ['12px', 'calc(100% - 12px)', '12px'] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }} />}
        </motion.div>
        <div className="space-y-4">
          <div>
            <p className="text-sm text-texto-suave">Monto a pagar</p>
            <p className="font-display text-4xl font-black">{formatoBs(compra.montoTotal)}</p>
          </div>
          <ol className="space-y-2 text-sm text-texto-suave">
            <li className="flex gap-2"><Smartphone className="mt-0.5 size-4 shrink-0 text-rojo-400" /> Abre la app de tu banco y elige pagar con QR.</li>
            <li className="flex gap-2"><QrCode className="mt-0.5 size-4 shrink-0 text-rojo-400" /> Escanea este código (o guárdalo y súbelo desde tu galería).</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-rojo-400" /> Confirma el pago: esta página se actualiza sola.</li>
          </ol>
          <p className="flex items-center gap-2 text-sm text-emerald-300">
            <span className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex size-2.5 rounded-full bg-emerald-400" /></span>
            Esperando tu pago…
          </p>
          <div className="flex flex-wrap gap-2">
            {deuda.urlQr && <a href={deuda.urlQr} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 border border-white/15 px-3 py-2 text-xs font-semibold hover:border-rojo-500"><ExternalLink className="size-3.5" /> Ver QR en grande</a>}
            <a href={deuda.urlPasarela} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 border border-white/15 px-3 py-2 text-xs font-semibold hover:border-rojo-500"><CreditCard className="size-3.5" /> Pagar con tarjeta o Tigo Money</a>
          </div>
          <p className="flex items-center gap-1.5 text-[11px] text-texto-tenue"><Lock className="size-3" /> Pago procesado de forma segura por Libélula. El QR vale hasta mañana.</p>
        </div>
      </div>
    </motion.section>
  )
}

function Resumen({ compra }) {
  return (
    <aside className="corte-diagonal border border-white/10 bg-negro-900 p-6 lg:sticky lg:top-28 lg:self-start">
      <h2 className="text-lg uppercase">{compra.esPreventa ? 'Tu reserva' : 'Tu compra'}</h2>
      <ul className="mt-4 space-y-3">
        {compra.lineas.map((l) => (
          <li key={l.productoId} className="flex items-start justify-between gap-3 text-sm">
            <span><span className="text-texto-tenue">{l.cantidad} ×</span> {l.concepto}</span>
            <span className="shrink-0 font-bold">{formatoBs(l.subtotal)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
        <div className="flex justify-between"><dt className="text-texto-suave">Subtotal</dt><dd>{formatoBs(compra.montoSubtotal)}</dd></div>
        <div className="flex justify-between"><dt className="text-texto-suave">Envío</dt><dd>{Number(compra.costoEnvio) ? formatoBs(compra.costoEnvio) : 'Gratis'}</dd></div>
        <div className="flex justify-between border-t border-white/10 pt-3 font-display text-2xl font-black"><dt>Total</dt><dd>{formatoBs(compra.montoTotal)}</dd></div>
      </dl>
      <p className="mt-5 flex gap-2 border-t border-white/10 pt-4 text-xs text-texto-tenue">
        <ShieldCheck className="size-4 shrink-0 text-emerald-400" />
        Tu {compra.esPreventa ? 'reserva' : 'pedido'} se registra en cuanto se confirme el pago. Si no pagas, no se guarda nada.
      </p>
    </aside>
  )
}

/** Animación de pago exitoso: anillos que se expanden, check que rebota y destellos. */
function Celebracion() {
  return (
    <motion.div key="celebracion" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="grid min-h-[420px] place-items-center text-center">
      <div className="relative grid place-items-center">
        {[0, 0.25, 0.5].map((retraso) => (
          <motion.span key={retraso} className="absolute size-32 rounded-full border-2 border-emerald-400" initial={{ scale: 0.6, opacity: 0.9 }} animate={{ scale: 2.6, opacity: 0 }} transition={{ duration: 1.6, delay: retraso, repeat: Infinity }} />
        ))}
        {Array.from({ length: 12 }, (_, i) => (
          <motion.span
            key={i}
            className="absolute size-2 rounded-full bg-rojo-400"
            initial={{ x: 0, y: 0, opacity: 1 }}
            animate={{ x: Math.cos((i / 12) * Math.PI * 2) * 140, y: Math.sin((i / 12) * Math.PI * 2) * 140, opacity: 0 }}
            transition={{ duration: 1.1, delay: 0.35, ease: 'easeOut' }}
          />
        ))}
        <motion.span
          initial={{ scale: 0, rotate: -120 }}
          animate={{ scale: [0, 1.25, 1], rotate: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="relative grid size-32 place-items-center rounded-full bg-emerald-500 shadow-[0_0_80px_-10px_rgb(16_185_129/0.9)]"
        >
          <CheckCircle2 className="size-20 text-white" />
        </motion.span>
      </div>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="mt-10">
        <p className="font-display text-3xl font-black uppercase sm:text-4xl">¡Pago recibido!</p>
        <p className="mt-2 text-texto-suave">Estamos preparando tu nota de compra…</p>
      </motion.div>
    </motion.div>
  )
}

function Exito({ compra }) {
  const enlace = compra.esPreventa ? `/mi-cuenta/preventas/${compra.preventaId}` : `/mi-cuenta/pedidos/${compra.ventaId}`
  return (
    <motion.div key="exito" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8">
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto flex max-w-[760px] items-center gap-4 border border-emerald-400/30 bg-emerald-400/5 p-5">
        <motion.span animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 0.8 }}><PackageCheck className="size-10 shrink-0 text-emerald-300" /></motion.span>
        <div>
          <p className="font-display text-lg font-bold uppercase text-emerald-200">¡{compra.esPreventa ? 'Reserva' : 'Compra'} realizada con éxito!</p>
          <p className="text-sm text-texto-suave">Recibimos tu pago. Esta es tu nota de compra: puedes imprimirla o guardarla en PDF.</p>
        </div>
      </motion.div>
      <NotaCompra ventaId={compra.ventaId} preventaId={compra.preventaId} />
      <div className="flex flex-wrap justify-center gap-3">
        <Boton to={enlace} variante="contorno">Seguir mi {compra.esPreventa ? 'reserva' : 'pedido'} <ArrowRight className="size-4" /></Boton>
        <Boton to="/catalogo" variante="fantasma">Seguir comprando</Boton>
      </div>
    </motion.div>
  )
}

function Aviso({ icono: Icono, titulo, children, accion }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-xl space-y-4 border border-amber-400/30 bg-amber-400/5 p-6 text-center">
      <Icono className="mx-auto size-12 text-amber-300" />
      <p className="font-display text-xl font-bold uppercase text-amber-100">{titulo}</p>
      <p className="text-sm text-texto-suave">{children}</p>
      {accion}
    </motion.div>
  )
}

export default function Pagar() {
  const { id } = useParams()
  const cliente = useApolloClient()
  const { data, loading } = useQuery(MI_COMPRA, { variables: { id }, fetchPolicy: 'network-only' })
  const [verificar] = useMutation(VERIFICAR, { variables: { id } })
  const [celebrando, setCelebrando] = useState(false)
  const temporizador = useRef(null)
  const compra = data?.miCompra
  const esperando = compra?.estado === 'PENDIENTE' && compra.deuda?.estado === 'PENDIENTE'

  // Mientras se muestra el QR, se pregunta a Libélula si ya llegó el pago
  useEffect(() => {
    if (!esperando) return undefined
    const intervalo = setInterval(async () => {
      try {
        const { data: respuesta } = await verificar()
        const actual = respuesta?.verificarCompra
        if (actual?.estado === 'COMPLETADO') {
          if (!actual.esPreventa) vaciarCarrito()
          cliente.cache.evict({ fieldName: 'productos' })
          cliente.cache.gc()
          setCelebrando(true)
          toast.success('¡Pago recibido!')
          temporizador.current = setTimeout(() => setCelebrando(false), 2600)
        }
      } catch {
        // sin conexión momentánea: se vuelve a intentar en la próxima vuelta
      }
    }, CADA_CUANTO)
    return () => clearInterval(intervalo)
  }, [esperando, verificar, cliente])
  useEffect(() => () => clearTimeout(temporizador.current), [])

  if (loading && !compra) return <div className="contenedor py-16"><div className="h-96 animate-pulse bg-negro-850" /></div>
  if (!compra) return <NoEncontrado />

  const completada = compra.estado === 'COMPLETADO'
  return (
    <>
      <EncabezadoPagina etiqueta="Pago seguro" titulo={completada ? '¡Gracias por tu compra!' : 'Pagar con QR'} />
      <section className="contenedor py-10">
        <AnimatePresence mode="wait">
          {celebrando ? (
            <Celebracion />
          ) : completada ? (
            <Exito compra={compra} />
          ) : compra.estado === 'PAGADO_SIN_PEDIDO' ? (
            <Aviso icono={ShieldAlert} titulo="Recibimos tu pago, pero…" accion={<Boton to="/catalogo" variante="contorno">Volver a la tienda</Boton>}>
              Mientras pagabas se agotó alguno de los productos y no pudimos registrar tu pedido. Te devolveremos el dinero:
              nos comunicaremos contigo al correo o celular de tu cuenta. Disculpa las molestias.
            </Aviso>
          ) : !esperando ? (
            <Aviso icono={TimerOff} titulo="Este QR ya no está vigente" accion={<Boton to={compra.esPreventa ? '/preventa' : '/checkout'}><RefreshCw className="size-4" /> Volver a confirmar</Boton>}>
              El código venció sin que se registrara el pago y no se guardó ningún pedido. Vuelve a confirmar tu compra para generar uno nuevo.
            </Aviso>
          ) : (
            <motion.div key="qr" className="grid gap-8 lg:grid-cols-[1fr_380px]" exit={{ opacity: 0, scale: 0.95 }}>
              <QR compra={compra} />
              <Resumen compra={compra} />
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </>
  )
}
