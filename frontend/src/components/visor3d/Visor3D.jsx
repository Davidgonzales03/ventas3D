// Visor 3D del producto. Se carga de forma diferida (React.lazy) porque Three.js es pesado.
import { Bounds, Center, ContactShadows, Environment, OrbitControls, useBounds, useGLTF, useProgress } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { Expand, Hand, Minimize, Pause, Play, RotateCcw } from 'lucide-react'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'

import { DECODIFICADOR_DRACO, urlEntorno } from './entornos'

function Modelo({ url, escala, alCargar }) {
  const { scene } = useGLTF(url, DECODIFICADOR_DRACO)
  useEffect(() => alCargar(), [alCargar])
  return <primitive object={scene} scale={escala} />
}

/** Registra la función que vuelve a encuadrar el modelo (para el botón de restablecer). */
function Encuadre({ registrar }) {
  const bounds = useBounds()
  useEffect(() => registrar(() => bounds.refresh().clip().fit()), [bounds, registrar])
  return null
}

function BotonVisor({ etiqueta, onClick, activo, children }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ scale: 1.12 }}
      whileTap={{ scale: 0.85, rotate: -15 }}
      aria-label={etiqueta}
      title={etiqueta}
      aria-pressed={activo}
      className={`grid size-10 cursor-pointer place-items-center rounded-full border backdrop-blur-md transition-colors ${
        activo ? 'border-rojo-500 bg-rojo-500 text-white shadow-brillo' : 'border-white/15 bg-negro-950/60 text-white/80 hover:text-white'
      }`}
    >
      {children}
    </motion.button>
  )
}

export default function Visor3D({ modelo, nombre }) {
  const contenedor = useRef(null)
  const encuadrar = useRef(null)
  const visible = useInView(contenedor, { amount: 0.1 })
  const { progress } = useProgress()
  const [cargado, setCargado] = useState(false)
  const [girando, setGirando] = useState(modelo.autoRotar)
  const [pantallaCompleta, setPantallaCompleta] = useState(false)
  const [interactuo, setInteractuo] = useState(false)
  const marcarCargado = useCallback(() => setCargado(true), [])
  const registrarEncuadre = useCallback((funcion) => {
    encuadrar.current = funcion
  }, [])

  useEffect(() => {
    const cambiar = () => setPantallaCompleta(document.fullscreenElement === contenedor.current)
    document.addEventListener('fullscreenchange', cambiar)
    return () => document.removeEventListener('fullscreenchange', cambiar)
  }, [])

  function alternarPantallaCompleta() {
    if (document.fullscreenElement) document.exitFullscreen()
    else contenedor.current?.requestFullscreen?.()
  }

  return (
    <div
      ref={contenedor}
      className="group/visor relative isolate aspect-square w-full overflow-hidden select-none"
      style={{ backgroundColor: modelo.colorFondo }}
    >
      {/* Resplandor rojo de la marca detrás del producto */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-0 bg-[radial-gradient(circle_at_50%_60%,rgb(227_20_28/0.22),transparent_60%)]" />

      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={[1, 2]}
        camera={{ position: [0, 0.6, 3], fov: 40 }}
        gl={{ antialias: true }}
        onPointerDown={() => setInteractuo(true)}
        aria-label={`Modelo 3D de ${nombre}. Arrastra para girarlo.`}
      >
        <Suspense fallback={null}>
          <Environment files={urlEntorno(modelo.entorno)} environmentIntensity={Number(modelo.intensidadLuz)} />
          <Bounds fit clip observe margin={1.15}>
            <Center top>
              <Modelo url={modelo.archivoUrl} escala={Number(modelo.escala)} alCargar={marcarCargado} />
            </Center>
            <Encuadre registrar={registrarEncuadre} />
          </Bounds>
          <ContactShadows position={[0, 0, 0]} opacity={0.55} scale={6} blur={2.6} far={3} />
        </Suspense>
        <OrbitControls
          makeDefault
          autoRotate={girando}
          autoRotateSpeed={Number(modelo.velocidadRotacion) * 1.5}
          enablePan={false}
          enableDamping
          minPolarAngle={0.2}
          maxPolarAngle={Math.PI / 2 + 0.1}
        />
      </Canvas>

      {/* Póster + progreso mientras se descarga el modelo */}
      <AnimatePresence>
        {!cargado && (
          <motion.div exit={{ opacity: 0, scale: 1.05 }} transition={{ duration: 0.6 }} className="absolute inset-0 grid place-items-center">
            {modelo.posterUrl && <img src={modelo.posterUrl} alt="" className="absolute inset-0 size-full object-contain opacity-40 blur-[2px]" />}
            <div className="relative flex flex-col items-center gap-3">
              <motion.div className="size-14 rounded-full border-2 border-white/15 border-t-rojo-500" animate={{ rotate: 360 }} transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }} />
              <p className="font-display text-sm font-bold">{Math.round(progress)}%</p>
              <p className="text-xs uppercase tracking-widest text-texto-suave">Cargando modelo 3D</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pista de uso: desaparece al primer contacto */}
      <AnimatePresence>
        {cargado && !interactuo && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-negro-950/70 px-4 py-2 text-xs text-white backdrop-blur-md"
          >
            <motion.span animate={{ x: [-6, 6, -6] }} transition={{ duration: 1.6, repeat: Infinity }}><Hand className="size-4" /></motion.span>
            Arrastra para girar · Pellizca o usa la rueda para acercar
          </motion.div>
        )}
      </AnimatePresence>

      <span className="pointer-events-none absolute top-4 left-4 flex items-center gap-2 bg-rojo-500 px-3 py-1.5 font-display text-[10px] font-black uppercase tracking-widest text-white shadow-brillo">
        <span className="size-1.5 animate-pulse rounded-full bg-white" /> Vista 3D
      </span>

      <div className="absolute top-4 right-4 flex flex-col gap-2">
        <BotonVisor etiqueta={girando ? 'Detener giro' : 'Girar automáticamente'} activo={girando} onClick={() => setGirando((v) => !v)}>
          {girando ? <Pause className="size-4" /> : <Play className="size-4" />}
        </BotonVisor>
        <BotonVisor etiqueta="Restablecer vista" onClick={() => encuadrar.current?.()}>
          <RotateCcw className="size-4" />
        </BotonVisor>
        <BotonVisor etiqueta={pantallaCompleta ? 'Salir de pantalla completa' : 'Pantalla completa'} activo={pantallaCompleta} onClick={alternarPantallaCompleta}>
          {pantallaCompleta ? <Minimize className="size-4" /> : <Expand className="size-4" />}
        </BotonVisor>
      </div>

      {(modelo.autor || modelo.licencia) && (
        <p className="pointer-events-auto absolute right-3 bottom-2 max-w-[60%] truncate text-right text-[10px] text-white/40">
          Modelo:{' '}
          {modelo.fuenteUrl ? <a href={modelo.fuenteUrl} target="_blank" rel="noreferrer" className="hover:text-white/70">{modelo.autor}</a> : modelo.autor}
          {modelo.licencia && ` · ${modelo.licencia}`}
        </p>
      )}
    </div>
  )
}
