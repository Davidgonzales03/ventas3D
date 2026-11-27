// Realidad aumentada: el producto sobre el piso o la mesa del cliente, a través de la cámara del celular.
// Usa <model-viewer> de Google (WebXR / Scene Viewer en Android, Quick Look en iPhone). Se carga de forma diferida.
import '@google/model-viewer/dist/model-viewer.min.js'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, Hand, Move3d, ScanEye, ShieldAlert, Smartphone } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { DECODIFICADOR_DRACO, DECODIFICADOR_MESHOPT, urlEntorno } from './entornos'

// Los decodificadores se configuran antes de cargar el primer modelo (servidos desde /public, sin CDN)
const ModelViewer = customElements.get('model-viewer')
ModelViewer.dracoDecoderLocation = DECODIFICADOR_DRACO
ModelViewer.meshoptDecoderLocation = DECODIFICADOR_MESHOPT

const PASOS = [
  { icono: Camera, texto: 'Toca “Ver en tu espacio” y permite el uso de la cámara.' },
  { icono: Move3d, texto: 'Apunta al piso o a una mesa y mueve el celular despacio hasta que aparezca.' },
  { icono: Hand, texto: 'Arrástralo para moverlo y gíralo con dos dedos. Se ve a tamaño real.' },
]

function CodigoQR({ url }) {
  const [imagen, setImagen] = useState(null)
  useEffect(() => {
    let vigente = true
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#050506', light: '#ffffff' } }).then((dato) => vigente && setImagen(dato))
    return () => { vigente = false }
  }, [url])
  return imagen ? <img src={imagen} alt="Código QR para abrir este producto en el celular" className="size-36 shrink-0 bg-white p-2" /> : <div className="size-36 shrink-0 animate-pulse bg-white/10" />
}

/** Qué ve el cliente debajo del visor según su dispositivo: pasos, QR (en PC) o por qué no hay RA. */
function Indicaciones({ estado, esCelular }) {
  if (estado === 'cargando' && esCelular) {
    return <p className="animate-pulse text-sm text-texto-suave">Preparando la realidad aumentada…</p>
  }
  if (estado === 'disponible') {
    return (
      <ol className="space-y-3">
        {PASOS.map(({ icono: Icono, texto }, i) => (
          <motion.li key={texto} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 * i }} className="flex items-start gap-3 text-sm text-texto-suave">
            <span className="grid size-8 shrink-0 place-items-center border border-rojo-500/40 bg-rojo-500/10 text-rojo-400"><Icono className="size-4" /></span>
            <span className="pt-1.5">{texto}</span>
          </motion.li>
        ))}
      </ol>
    )
  }
  if (!esCelular) {
    // Una PC no tiene realidad aumentada: se ofrece abrir la misma ficha en el celular
    const enlace = `${window.location.origin}${window.location.pathname}?vista=ra`
    return (
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <CodigoQR url={enlace} />
        <div>
          <p className="flex items-center gap-2 font-display font-bold uppercase"><Smartphone className="size-5 text-rojo-400" /> Míralo en tu espacio</p>
          <p className="mt-2 text-sm text-texto-suave">Escanea el código con la cámara de tu celular: se abrirá este producto listo para verlo con realidad aumentada sobre tu escritorio o tu piso.</p>
          <p className="mt-2 text-xs text-texto-tenue">Funciona en Android con ARCore y en iPhone/iPad con iOS 12 o superior.</p>
        </div>
      </div>
    )
  }
  return (
    <div className="flex items-start gap-3 text-sm text-texto-suave">
      <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-300" />
      <p>
        {window.isSecureContext
          ? 'Tu celular o navegador no admite realidad aumentada. Prueba con Chrome en Android (con ARCore) o Safari en iPhone. Mientras tanto puedes girar el modelo con el dedo.'
          : 'La realidad aumentada necesita una conexión segura (https). Ábrela desde la dirección pública de la tienda.'}
      </p>
    </div>
  )
}

export default function VisorRA({ modelo, nombre }) {
  const visor = useRef(null)
  const [estado, setEstado] = useState('cargando') // cargando | disponible | sin-ra | error
  const [progreso, setProgreso] = useState(0)
  const [esCelular] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  const escala = Number(modelo.escala) || 1

  useEffect(() => {
    const elemento = visor.current
    const alCargar = () => setEstado(elemento.canActivateAR ? 'disponible' : 'sin-ra')
    const alFallar = () => setEstado('error')
    const alProgresar = (e) => setProgreso(e.detail.totalProgress)
    const alCambiarRA = (e) => {
      if (e.detail.status === 'failed') toast.error('No se pudo iniciar la realidad aumentada', { description: 'Revisa el permiso de la cámara e inténtalo con más luz.' })
    }
    elemento.addEventListener('load', alCargar)
    elemento.addEventListener('error', alFallar)
    elemento.addEventListener('progress', alProgresar)
    elemento.addEventListener('ar-status', alCambiarRA)
    return () => {
      elemento.removeEventListener('load', alCargar)
      elemento.removeEventListener('error', alFallar)
      elemento.removeEventListener('progress', alProgresar)
      elemento.removeEventListener('ar-status', alCambiarRA)
    }
  }, [])

  return (
    <div className="bg-negro-900">
      <div className="relative aspect-square w-full" style={{ backgroundColor: modelo.colorFondo }}>
        <model-viewer
          ref={visor}
          src={modelo.archivoUrl}
          poster={modelo.posterUrl ?? undefined}
          alt={`Modelo 3D de ${nombre} para realidad aumentada`}
          ar
          ar-modes="webxr scene-viewer quick-look"
          ar-placement="floor"
          ar-scale="auto"
          camera-controls
          touch-action="pan-y"
          auto-rotate
          shadow-intensity="1"
          environment-image={urlEntorno(modelo.entorno)}
          exposure={String(Number(modelo.intensidadLuz) || 1)}
          scale={`${escala} ${escala} ${escala}`}
          style={{ width: '100%', height: '100%', backgroundColor: 'transparent', '--poster-color': 'transparent' }}
        >
          <button
            slot="ar-button"
            className="corte-diagonal absolute bottom-5 left-1/2 flex -translate-x-1/2 cursor-pointer items-center gap-2 bg-rojo-500 px-6 py-3.5 font-display text-sm font-bold uppercase tracking-wider text-white shadow-brillo-fuerte transition-colors hover:bg-rojo-400"
          >
            <ScanEye className="size-5" /> Ver en tu espacio
          </button>
          <div slot="progress-bar" />
        </model-viewer>

        <AnimatePresence>
          {estado === 'cargando' && (
            <motion.div exit={{ opacity: 0 }} className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/5">
              <motion.div className="h-full bg-rojo-500 shadow-brillo" animate={{ width: `${Math.round(progreso * 100)}%` }} />
            </motion.div>
          )}
        </AnimatePresence>
        <span className="pointer-events-none absolute top-4 left-4 flex items-center gap-1.5 bg-rojo-500 px-2.5 py-1 font-display text-[10px] font-black uppercase tracking-widest text-white shadow-brillo">
          <ScanEye className="size-3.5" /> Realidad aumentada
        </span>
      </div>

      <div className="border-t border-white/5 p-5">
        {estado === 'error'
          ? <p className="text-sm text-rojo-300">No se pudo cargar el modelo 3D de este producto.</p>
          : <Indicaciones estado={estado} esCelular={esCelular} />}
      </div>
    </div>
  )
}
