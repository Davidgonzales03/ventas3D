import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, ChevronDown, Clock, CreditCard, ExternalLink, FileText, ImageUp, QrCode, RefreshCw, Smartphone, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import Boton from '@/components/ui/Boton'
import { mensajeError } from '@/utilidades/errores'
import { formatoBs } from '@/utilidades/formato'

const DISPONIBLE = gql`query LibelulaDisponible { libelulaDisponible }`
const QR_TIENDA = gql`query QrCobroTienda { qrCobroTienda { titular entidad validoHasta imagenUrl } }`
const CAMPOS_DEUDA = `id estado monto urlQr urlPasarela formaPago`
const INICIAR = gql`mutation IniciarPagoLibelula($ventaId: ID, $preventaId: ID) { iniciarPagoLibelula(ventaId: $ventaId, preventaId: $preventaId) { ${CAMPOS_DEUDA} } }`
const VERIFICAR = gql`mutation VerificarPagoLibelula($ventaId: ID, $preventaId: ID) { verificarPagoLibelula(ventaId: $ventaId, preventaId: $preventaId) { ${CAMPOS_DEUDA} } }`
const ENVIAR_COMPROBANTE = gql`
  mutation EnviarComprobante($comprobante: Upload!, $ventaId: ID, $preventaId: ID, $referencia: String) {
    enviarComprobantePago(comprobante: $comprobante, ventaId: $ventaId, preventaId: $preventaId, referenciaBancaria: $referencia) {
      id estado
    }
  }
`

const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const MAX_MB = 5
const CADA_CUANTO = 5000 // ms entre consultas a Libélula mientras se muestra el QR

function useRestante(limite) {
  const calcular = () => Math.max(0, new Date(limite).getTime() - Date.now())
  const [ms, setMs] = useState(calcular)
  useEffect(() => {
    const temporizador = setInterval(() => setMs(Math.max(0, new Date(limite).getTime() - Date.now())), 1000)
    return () => clearInterval(temporizador)
  }, [limite])
  return ms
}

function Plazo({ limite }) {
  const ms = useRestante(limite)
  const h = Math.floor(ms / 3600000)
  const m = Math.floor(ms / 60000) % 60
  const s = Math.floor(ms / 1000) % 60
  const urgente = ms < 3600000
  return (
    <p className={`flex items-center gap-2 text-sm ${urgente ? 'text-rojo-300' : 'text-texto-suave'}`}>
      <Clock className={`size-4 ${urgente ? 'animate-pulse' : ''}`} />
      {ms > 0 ? (
        <>Tienes <b className="font-display tabular-nums text-white">{String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}</b> para pagar</>
      ) : 'El plazo para pagar venció'}
    </p>
  )
}

/** Zona para arrastrar o elegir el comprobante (imagen o PDF) de una transferencia hecha sin el QR. */
function SubirComprobante({ ventaId, preventaId, alEnviar }) {
  const entrada = useRef(null)
  const [archivo, setArchivo] = useState(null)
  const [vista, setVista] = useState(null)
  const [encima, setEncima] = useState(false)
  const [referencia, setReferencia] = useState('')
  const [enviar, { loading }] = useMutation(ENVIAR_COMPROBANTE)

  // La vista previa usa una URL temporal del navegador: se libera al cambiar de archivo o al salir
  useEffect(() => () => vista && URL.revokeObjectURL(vista), [vista])

  function elegir(nuevo) {
    if (!nuevo) return
    if (!TIPOS.includes(nuevo.type)) return toast.error('El comprobante debe ser una imagen (JPG, PNG, WEBP) o un PDF.')
    if (nuevo.size > MAX_MB * 1024 * 1024) return toast.error(`El comprobante supera los ${MAX_MB} MB.`)
    setVista(nuevo.type === 'application/pdf' ? null : URL.createObjectURL(nuevo))
    setArchivo(nuevo)
  }

  function quitar() {
    setVista(null)
    setArchivo(null)
  }

  async function confirmar() {
    try {
      await enviar({ variables: { comprobante: archivo, ventaId, preventaId, referencia: referencia.trim() } })
      toast.success('Comprobante enviado', { description: 'Te avisaremos cuando lo verifiquemos.' })
      quitar()
      alEnviar?.()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <div>
      <AnimatePresence mode="wait">
        {!archivo ? (
          <motion.button
            key="zona"
            type="button"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0, scale: encima ? 1.02 : 1 }}
            exit={{ opacity: 0, y: -10 }}
            onClick={() => entrada.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setEncima(true) }}
            onDragLeave={() => setEncima(false)}
            onDrop={(e) => { e.preventDefault(); setEncima(false); elegir(e.dataTransfer.files[0]) }}
            className={`flex w-full cursor-pointer flex-col items-center gap-3 border-2 border-dashed p-6 text-center transition-colors ${encima ? 'border-rojo-500 bg-rojo-500/10' : 'border-white/15 hover:border-rojo-500/60'}`}
          >
            <motion.span animate={{ y: [0, -6, 0] }} transition={{ duration: 1.8, repeat: Infinity }}>
              <ImageUp className="size-8 text-rojo-400" />
            </motion.span>
            <span className="font-display text-sm font-bold uppercase">Arrastra tu comprobante aquí</span>
            <span className="text-xs text-texto-tenue">o toca para elegirlo · JPG, PNG, WEBP o PDF hasta {MAX_MB} MB</span>
          </motion.button>
        ) : (
          <motion.div key="archivo" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="space-y-3">
            <div className="relative flex items-center gap-4 border border-white/10 bg-negro-900 p-3">
              {vista ? <img src={vista} alt="" className="size-20 object-cover" /> : <FileText className="size-12 text-rojo-400" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{archivo.name}</p>
                <p className="text-xs text-texto-tenue">{(archivo.size / 1024).toFixed(0)} KB</p>
              </div>
              <button onClick={quitar} aria-label="Quitar archivo" className="grid size-9 cursor-pointer place-items-center rounded-full hover:bg-white/10"><X className="size-4" /></button>
            </div>
            <input
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
              placeholder="N.º de transacción (opcional)"
              aria-label="Número de transacción"
              className="h-11 w-full border border-white/10 bg-negro-900 px-4 text-sm outline-none focus:border-rojo-500"
            />
            <Boton className="w-full" cargando={loading} onClick={confirmar}><Upload className="size-4" /> Enviar comprobante</Boton>
          </motion.div>
        )}
      </AnimatePresence>
      <input ref={entrada} type="file" accept={TIPOS.join(',')} className="hidden" onChange={(e) => { elegir(e.target.files[0]); e.target.value = '' }} />
    </div>
  )
}

/** Celebración cuando Libélula confirma el pago; luego la página se actualiza sola. */
function PagoRecibido({ forma }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="grid place-items-center gap-4 py-10 text-center">
      <motion.span
        initial={{ scale: 0, rotate: -90 }}
        animate={{ scale: [0, 1.25, 1], rotate: 0 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        className="grid size-24 place-items-center rounded-full bg-emerald-500 shadow-[0_0_60px_-10px_rgb(16_185_129/0.9)]"
      >
        <CheckCircle2 className="size-14 text-white" />
      </motion.span>
      <p className="font-display text-2xl font-black uppercase">¡Pago recibido!</p>
      <p className="text-sm text-texto-suave">Libélula confirmó tu pago{forma ? ` (${forma})` : ''}. Ya estamos preparando todo.</p>
    </motion.div>
  )
}

/** QR real del banco generado por Libélula; consulta cada pocos segundos si ya se pagó. */
function QRLibelula({ codigo, monto, limite, ventaId, preventaId, alEnviar }) {
  const variables = { ventaId, preventaId }
  const [iniciar, { data, loading, error }] = useMutation(INICIAR, { variables })
  const [verificar] = useMutation(VERIFICAR, { variables })
  const [pagado, setPagado] = useState(null)
  const deuda = data?.iniciarPagoLibelula
  // La página puede volver a crear `alEnviar` en cada render: se guarda aparte para no reiniciar la consulta
  const avisar = useRef(alEnviar)
  useEffect(() => {
    avisar.current = alEnviar
  }, [alEnviar])

  // Genera (o recupera) el cobro una sola vez al mostrar el bloque
  useEffect(() => {
    iniciar().catch(() => {})
  }, [iniciar])

  // Mientras se muestra el QR, se pregunta a Libélula si ya llegó el pago
  useEffect(() => {
    if (!deuda || pagado) return undefined
    const temporizador = setInterval(async () => {
      try {
        const { data: respuesta } = await verificar()
        const actual = respuesta?.verificarPagoLibelula
        if (actual?.estado === 'PAGADA') {
          setPagado(actual)
          toast.success('¡Pago recibido!', { description: `${codigo} quedó pagado.` })
          setTimeout(() => avisar.current?.(), 2500)
        }
      } catch {
        // sin conexión momentánea: se vuelve a intentar en la próxima vuelta
      }
    }, CADA_CUANTO)
    return () => clearInterval(temporizador)
  }, [deuda, pagado, verificar, codigo])

  if (pagado) return <PagoRecibido forma={pagado.formaPago} />

  if (error) {
    return (
      <div className="space-y-3 border border-amber-400/30 bg-amber-400/5 p-4 text-sm">
        <p className="text-amber-200">{mensajeError(error)}</p>
        <Boton variante="contorno" tamano="sm" onClick={() => iniciar().catch(() => {})}><RefreshCw className="size-4" /> Intentar de nuevo</Boton>
      </div>
    )
  }

  return (
    <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-center">
      <motion.div
        initial={{ rotateY: 90 }}
        animate={{ rotateY: 0 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        className="relative mx-auto bg-white p-3 shadow-brillo-fuerte"
      >
        {deuda?.urlQr ? (
          <img src={deuda.urlQr} alt={`QR para pagar ${codigo}`} className="size-52 sm:size-56" />
        ) : (
          <div className="grid size-52 place-items-center bg-neutral-100 text-center text-xs text-neutral-500 sm:size-56">
            {loading || !deuda ? (
              <span className="flex flex-col items-center gap-2"><RefreshCw className="size-6 animate-spin" /> Generando tu QR…</span>
            ) : 'Este cobro se paga desde la pasarela'}
          </div>
        )}
        {deuda?.urlQr && <motion.span aria-hidden className="absolute inset-x-3 h-0.5 bg-rojo-500 shadow-brillo" animate={{ top: ['12px', 'calc(100% - 12px)', '12px'] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }} />}
      </motion.div>
      <div className="space-y-3">
        <p className="text-sm text-texto-suave">Monto a pagar</p>
        <p className="font-display text-4xl font-black">{formatoBs(monto)}</p>
        {limite && <Plazo limite={limite} />}
        <ol className="space-y-1.5 text-sm text-texto-suave">
          <li className="flex gap-2"><Smartphone className="mt-0.5 size-4 shrink-0 text-rojo-400" /> Abre la app de tu banco y elige pagar con QR.</li>
          <li className="flex gap-2"><QrCode className="mt-0.5 size-4 shrink-0 text-rojo-400" /> Escanea este código (o guárdalo y súbelo desde tu galería).</li>
          <li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-rojo-400" /> Confirma el pago: aquí se actualiza solo.</li>
        </ol>
        {deuda && (
          <p className="flex items-center gap-2 text-xs text-emerald-300">
            <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex size-2 rounded-full bg-emerald-400" /></span>
            Esperando tu pago…
          </p>
        )}
        {deuda && (
          <div className="flex flex-wrap gap-2 pt-1">
            {deuda.urlQr && <a href={deuda.urlQr} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 border border-white/15 px-3 py-2 text-xs font-semibold hover:border-rojo-500"><ExternalLink className="size-3.5" /> Ver QR en grande</a>}
            <a href={deuda.urlPasarela} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 border border-white/15 px-3 py-2 text-xs font-semibold hover:border-rojo-500"><CreditCard className="size-3.5" /> Pagar con tarjeta o Tigo Money</a>
          </div>
        )}
        <p className="text-[11px] text-texto-tenue">Pago procesado de forma segura por Libélula.</p>
      </div>
    </div>
  )
}

/** Sin Libélula: el QR de cobro de la tienda (se paga el monto exacto y luego se sube el comprobante). */
function QRTienda({ monto, limite, esPedido }) {
  const { data, loading } = useQuery(QR_TIENDA, { fetchPolicy: 'cache-and-network' })
  const qr = data?.qrCobroTienda
  if (loading && !data) return <div className="h-56 animate-pulse bg-white/5" />

  const pasos = (
    <div className="space-y-3">
      <p className="font-display text-3xl font-black">{formatoBs(monto)}</p>
      {limite && <Plazo limite={limite} />}
      {qr ? (
        <ol className="space-y-2 text-sm text-texto-suave">
          <li className="flex gap-2"><Smartphone className="mt-0.5 size-4 shrink-0 text-rojo-400" /> Escanea el QR con la app de tu banco o billetera.</li>
          <li className="flex gap-2"><CreditCard className="mt-0.5 size-4 shrink-0 text-rojo-400" /> Paga exactamente <b className="text-white">{formatoBs(monto)}</b>.</li>
          <li className="flex gap-2"><Upload className="mt-0.5 size-4 shrink-0 text-rojo-400" /> Sube abajo el comprobante: lo verificamos y confirmamos tu {esPedido ? 'pedido' : 'reserva'}.</li>
        </ol>
      ) : (
        <p className="text-sm text-texto-suave">Transfiere el monto exacto y sube aquí el comprobante: lo verificamos y confirmamos tu {esPedido ? 'pedido' : 'reserva'}.</p>
      )}
    </div>
  )
  if (!qr) return pasos

  return (
    <div className="grid items-center gap-6 sm:grid-cols-[auto_1fr]">
      <div className="space-y-2">
        <motion.a href={qr.imagenUrl} target="_blank" rel="noreferrer" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} className="block bg-white p-2">
          <img src={qr.imagenUrl} alt="QR para pagar" className="mx-auto size-56 object-contain sm:size-64" />
        </motion.a>
        <p className="text-center text-xs text-texto-suave">A nombre de <b className="text-white">{qr.titular}</b>{qr.entidad && ` · ${qr.entidad}`}</p>
        <a href={qr.imagenUrl} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 text-xs text-texto-tenue hover:text-white"><ExternalLink className="size-3.5" /> Ver QR en grande</a>
      </div>
      {pasos}
    </div>
  )
}

/**
 * Pago por QR de un pedido o una preventa. Con Libélula configurada muestra el QR real del banco y detecta
 * el pago sola; sin ella (o si el cliente pagó por otro medio) se sube el comprobante para que la tienda lo revise.
 */
export default function PagoQR({ codigo, monto, limite, ventaId, preventaId, alEnviar }) {
  const { data } = useQuery(DISPONIBLE, { fetchPolicy: 'cache-first' })
  const conLibelula = data?.libelulaDisponible
  const [mostrarComprobante, setMostrarComprobante] = useState(false)

  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="corte-diagonal border border-rojo-500/40 bg-gradient-to-br from-rojo-900/30 to-negro-900 p-5 sm:p-7"
    >
      <h2 className="flex items-center gap-2 text-xl uppercase"><QrCode className="size-6 text-rojo-400" /> Paga con QR</h2>
      <div className="mt-5">
        {data === undefined ? (
          <div className="h-56 animate-pulse bg-white/5" />
        ) : conLibelula ? (
          <QRLibelula codigo={codigo} monto={monto} limite={limite} ventaId={ventaId} preventaId={preventaId} alEnviar={alEnviar} />
        ) : (
          <QRTienda monto={monto} limite={limite} esPedido={Boolean(ventaId)} />
        )}
      </div>

      {conLibelula ? (
        <div className="mt-6 border-t border-white/10 pt-4">
          <button onClick={() => setMostrarComprobante((v) => !v)} className="flex w-full cursor-pointer items-center justify-between text-left text-sm text-texto-suave hover:text-white">
            ¿Ya pagaste por transferencia sin usar este QR? Sube tu comprobante
            <motion.span animate={{ rotate: mostrarComprobante ? 180 : 0 }}><ChevronDown className="size-4" /></motion.span>
          </button>
          <AnimatePresence initial={false}>
            {mostrarComprobante && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="pt-4"><SubirComprobante ventaId={ventaId} preventaId={preventaId} alEnviar={alEnviar} /></div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : data !== undefined && (
        <div className="mt-6"><SubirComprobante ventaId={ventaId} preventaId={preventaId} alEnviar={alEnviar} /></div>
      )}
    </motion.section>
  )
}
