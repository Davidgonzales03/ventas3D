import { useQuery } from '@apollo/client/react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Bike, Building2, Bus, CalendarDays, Clock, CreditCard, Home, IdCard, Info, MapPin, Navigation, PackageCheck, Phone, Route, Signpost, Store, Sun, Sunset, Truck, User,
} from 'lucide-react'
import { lazy, Suspense } from 'react'

import Campo from '@/components/ui/Campo'
import TarjetaOpcion from '@/components/ui/TarjetaOpcion'
import { DEPARTAMENTOS } from '@/utilidades/catalogo'
import { formatoBs } from '@/utilidades/formato'

import { DESTINOS } from './consultas'

const MapaUbicacion = lazy(() => import('./MapaUbicacion'))

const OPCIONES_ENTREGA = [
  { valor: 'RETIRO_TIENDA', icono: Store, titulo: 'Retiro en tienda', texto: 'Gratis · te avisamos cuando esté listo' },
  { valor: 'DOMICILIO_CIUDAD', icono: Bike, titulo: 'Delivery', texto: 'Santa Cruz de la Sierra · según distancia' },
  { valor: 'ENVIO_DEPARTAMENTAL', icono: Bus, titulo: 'Otro departamento', texto: 'Encomienda por flota a la terminal de buses' },
]

const HORARIOS = [
  { valor: 'CUALQUIERA', icono: Clock, titulo: 'Cualquier hora', texto: '9:00 a 19:00' },
  { valor: 'MANANA', icono: Sun, titulo: 'Mañana', texto: '9:00 a 12:30' },
  { valor: 'TARDE', icono: Sunset, titulo: 'Tarde', texto: '14:30 a 19:00' },
]

function Titulo({ numero, children }) {
  return (
    <h3 className="flex items-center gap-3 font-display text-sm font-bold uppercase tracking-widest">
      <span className="grid size-7 place-items-center bg-rojo-500 text-xs text-white">{numero}</span>
      {children}
    </h3>
  )
}

/** Botón-tarjeta pequeño para elegir departamento, terminal, flota u horario. */
function Ficha({ activa, alElegir, children, className = '' }) {
  return (
    <motion.button
      type="button"
      onClick={alElegir}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.97 }}
      aria-pressed={activa}
      className={`relative w-full cursor-pointer border p-3 text-left transition-colors ${activa ? 'border-rojo-500 bg-rojo-500/10 shadow-brillo' : 'border-white/10 bg-negro-900 hover:border-rojo-500/50'} ${className}`}
    >
      {children}
      {activa && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute top-2 right-2 size-2 rounded-full bg-rojo-500 shadow-brillo" />}
    </motion.button>
  )
}

function Receptor({ entrega, cambiar, conCarnet }) {
  return (
    <div className={`grid gap-4 ${conCarnet ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
      <Campo etiqueta={conCarnet ? 'Nombre de quien recoge' : 'Quién recibe'} icono={User} value={entrega.nombreReceptor} onChange={(e) => cambiar({ nombreReceptor: e.target.value })} />
      <Campo etiqueta="Celular de contacto" icono={Phone} tipo="tel" inputMode="numeric" maxLength={8} value={entrega.telefonoReceptor} onChange={(e) => cambiar({ telefonoReceptor: e.target.value.replace(/[^\d]/g, '') })} />
      {conCarnet && <Campo etiqueta="Carnet (CI) de quien recoge" icono={IdCard} value={entrega.ciReceptor} onChange={(e) => cambiar({ ciReceptor: e.target.value.toUpperCase() })} />}
    </div>
  )
}

function Retiro({ tienda }) {
  return (
    <div className="grid gap-4 border border-white/10 bg-negro-900 p-5 sm:grid-cols-[auto_1fr]">
      <Store className="size-10 text-rojo-400" />
      <div className="space-y-2">
        <p className="font-display text-lg font-bold uppercase">{tienda?.nombre ?? 'Tienda Central'}</p>
        <p className="flex items-center gap-2 text-sm text-texto-suave"><MapPin className="size-4 shrink-0 text-rojo-400" /> {tienda?.ubicacion ?? 'Santa Cruz de la Sierra'}</p>
        <p className="flex items-center gap-2 text-sm text-texto-suave"><Clock className="size-4 shrink-0 text-rojo-400" /> Lunes a sábado, 9:00 a 19:00</p>
        <p className="flex items-center gap-2 text-sm text-texto-suave"><PackageCheck className="size-4 shrink-0 text-rojo-400" /> Te avisamos cuando esté listo. Muestra el código de tu pedido al retirar.</p>
        {tienda?.punto && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${tienda.punto[0]},${tienda.punto[1]}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-rojo-300 hover:underline"
          >
            <Navigation className="size-3.5" /> Cómo llegar
          </a>
        )}
      </div>
    </div>
  )
}

function Delivery({ entrega, cambiar, tienda, perfil, cotizacion, cotizando }) {
  const guardada = perfil?.latitud && perfil?.direccion
  const usandoGuardada = guardada && entrega.punto?.[0] === Number(perfil.latitud) && entrega.punto?.[1] === Number(perfil.longitud) && entrega.direccion === perfil.direccion
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Titulo numero="1">¿Dónde entregamos?</Titulo>
        {guardada && (
          <Ficha
            activa={usandoGuardada}
            alElegir={() => cambiar({ punto: [Number(perfil.latitud), Number(perfil.longitud)], direccion: perfil.direccion })}
            className="flex items-center gap-3"
          >
            <Home className="size-5 shrink-0 text-rojo-400" />
            <span className="min-w-0">
              <span className="block text-xs uppercase tracking-widest text-texto-tenue">Mi dirección guardada</span>
              <span className="block truncate text-sm">{perfil.direccion}</span>
            </span>
          </Ficha>
        )}
        <Suspense fallback={<div className="grid h-72 animate-pulse place-items-center bg-negro-900 text-sm text-texto-tenue sm:h-80">Cargando mapa…</div>}>
          <MapaUbicacion tienda={tienda?.punto} punto={entrega.punto} alElegir={(punto) => cambiar({ punto })} />
        </Suspense>
        <AnimatePresence>
          {entrega.punto && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="grid grid-cols-3 divide-x divide-white/10 border border-white/10 bg-negro-900 text-center">
                {[
                  { icono: Route, titulo: 'Distancia', valor: cotizacion?.distanciaKm ? `${Number(cotizacion.distanciaKm).toFixed(1)} km` : '—' },
                  { icono: Truck, titulo: 'Costo', valor: cotizacion ? (Number(cotizacion.costo) === 0 ? 'Gratis' : formatoBs(cotizacion.costo)) : '—' },
                  { icono: CalendarDays, titulo: 'Llega', valor: cotizacion ? 'En 24 h hábiles' : '—' },
                ].map(({ icono: Icono, titulo, valor }) => (
                  <div key={titulo} className="p-3">
                    <Icono className="mx-auto size-4 text-rojo-400" />
                    <p className="mt-1 text-[10px] uppercase tracking-widest text-texto-tenue">{titulo}</p>
                    <p className={`font-display text-sm font-bold ${cotizando ? 'animate-pulse text-texto-tenue' : ''}`}>{cotizando ? '…' : valor}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Dirección (calle, número, barrio)" icono={MapPin} value={entrega.direccion} onChange={(e) => cambiar({ direccion: e.target.value })} />
          <Campo etiqueta="Referencia (color de casa, portón, piso…)" icono={Signpost} value={entrega.referencia} maxLength={255} onChange={(e) => cambiar({ referencia: e.target.value })} />
        </div>
      </div>

      <div className="space-y-3">
        <Titulo numero="2">¿En qué horario?</Titulo>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {HORARIOS.map(({ valor, icono: Icono, titulo, texto }) => (
            <Ficha key={valor} activa={entrega.horarioPreferido === valor} alElegir={() => cambiar({ horarioPreferido: valor })} className="text-center">
              <Icono className="mx-auto size-5 text-rojo-400" />
              <span className="mt-1 block font-display text-xs font-bold uppercase">{titulo}</span>
              <span className="block text-[11px] text-texto-tenue">{texto}</span>
            </Ficha>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <Titulo numero="3">¿Quién recibe?</Titulo>
        <Receptor entrega={entrega} cambiar={cambiar} />
      </div>
    </div>
  )
}

function EnvioTerminal({ entrega, cambiar }) {
  const { data, loading } = useQuery(DESTINOS)
  const tarifas = Object.fromEntries((data?.tarifasDepartamento ?? []).map((t) => [t.departamento, t]))
  const terminales = data?.terminales ?? []
  // Solo los departamentos con terminal y tarifa activa (Santa Cruz se atiende con delivery o retiro)
  const departamentos = Object.keys(DEPARTAMENTOS).filter((d) => tarifas[d] && terminales.some((t) => t.departamento === d))
  const delDepartamento = terminales.filter((t) => t.departamento === entrega.departamento)
  const terminal = terminales.find((t) => t.id === entrega.terminalId)
  const flotas = terminal?.flotas ?? []

  if (loading) return <div className="h-48 animate-pulse bg-negro-900" />
  if (departamentos.length === 0) {
    return <p className="border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-amber-200">Por ahora no hay envíos a otros departamentos. Elige delivery o retiro en tienda.</p>
  }

  function elegirDepartamento(departamento) {
    const unica = terminales.filter((t) => t.departamento === departamento)
    const nueva = unica.length === 1 ? unica[0] : null
    cambiar({ departamento, terminalId: nueva?.id ?? null, flotaId: nueva?.flotas.length === 1 ? nueva.flotas[0].id : null })
  }

  function elegirTerminal(t) {
    cambiar({ terminalId: t.id, flotaId: t.flotas.length === 1 ? t.flotas[0].id : null })
  }

  return (
    <div className="space-y-6">
      <div className="flex gap-3 border border-sky-400/20 bg-sky-400/5 p-4 text-sm text-texto-suave">
        <Info className="mt-0.5 size-5 shrink-0 text-sky-300" />
        <p>
          Despachamos tu pedido como <b className="text-white">encomienda</b> desde la Terminal Bimodal de Santa Cruz en la flota que elijas.
          Llega a la <b className="text-white">terminal de buses</b> de la ciudad de destino y quien recoge lo retira en la oficina de encomiendas de la flota presentando su <b className="text-white">carnet</b>.
          Te enviamos el número de guía apenas sale.
        </p>
      </div>

      <div className="space-y-3">
        <Titulo numero="1">Departamento de destino</Titulo>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          {departamentos.map((d) => (
            <Ficha key={d} activa={entrega.departamento === d} alElegir={() => elegirDepartamento(d)}>
              <span className="block font-display text-sm font-bold uppercase">{DEPARTAMENTOS[d]}</span>
              <span className="block text-xs text-rojo-300">{formatoBs(tarifas[d].costo)}</span>
              <span className="block text-[11px] text-texto-tenue">{tarifas[d].diasEstimados} día(s) hábil(es)</span>
            </Ficha>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {delDepartamento.length > 0 && (
          <motion.div key={entrega.departamento} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="space-y-3">
            <Titulo numero="2">Terminal donde se recoge</Titulo>
            <div className="grid gap-3 sm:grid-cols-2">
              {delDepartamento.map((t) => (
                <Ficha key={t.id} activa={entrega.terminalId === t.id} alElegir={() => elegirTerminal(t)} className="flex gap-3">
                  <Building2 className="mt-0.5 size-6 shrink-0 text-rojo-400" />
                  <span className="min-w-0">
                    <span className="block font-display text-sm font-bold uppercase">{t.nombre}</span>
                    <span className="block text-xs text-texto-suave">{t.ciudad}{t.direccion ? ` · ${t.direccion}` : ''}</span>
                    <span className="mt-1 block text-[11px] text-texto-tenue">{t.flotas.length} flota(s) llegan aquí</span>
                  </span>
                </Ficha>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {terminal && (
          <motion.div key={terminal.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="space-y-3">
            <Titulo numero="3">Flota que lleva tu pedido</Titulo>
            {flotas.length === 0 ? (
              <p className="text-sm text-amber-300">Ninguna flota llega a esta terminal por ahora. Elige otra.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {flotas.map((f) => (
                  <Ficha key={f.id} activa={entrega.flotaId === f.id} alElegir={() => cambiar({ flotaId: f.id })} className="flex items-center gap-3">
                    <motion.span animate={entrega.flotaId === f.id ? { x: [0, 6, 0] } : { x: 0 }} transition={{ duration: 1.2, repeat: entrega.flotaId === f.id ? Infinity : 0 }}>
                      <Bus className="size-6 text-rojo-400" />
                    </motion.span>
                    <span>
                      <span className="block font-display text-sm font-bold uppercase">{f.nombre}</span>
                      {f.telefono && <span className="block text-xs text-texto-tenue">Encomiendas: {f.telefono}</span>}
                    </span>
                  </Ficha>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {entrega.flotaId && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
          <Titulo numero="4">¿Quién recoge en la terminal?</Titulo>
          <Receptor entrega={entrega} cambiar={cambiar} conCarnet />
          <p className="flex items-center gap-2 text-xs text-texto-tenue"><CreditCard className="size-4 shrink-0" /> Debe presentar este mismo carnet en la oficina de encomiendas.</p>
        </motion.div>
      )}
    </div>
  )
}

/** Paso 1: cómo y dónde se entrega. `entrega` y `cambiar` vienen del checkout. */
export default function PasoEntrega({ entrega, cambiar, tienda, perfil, cotizacion, cotizando }) {
  const { tipo } = entrega
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        {OPCIONES_ENTREGA.map((opcion) => (
          <TarjetaOpcion key={opcion.valor} {...opcion} activa={tipo === opcion.valor} alElegir={() => cambiar({ tipo: opcion.valor })} />
        ))}
      </div>

      <motion.div key={tipo} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="space-y-6">
        {tipo === 'RETIRO_TIENDA' && (
          <>
            <Retiro tienda={tienda} />
            <div className="space-y-3">
              <Titulo numero="1">¿Quién retira?</Titulo>
              <Receptor entrega={entrega} cambiar={cambiar} />
            </div>
          </>
        )}
        {tipo === 'DOMICILIO_CIUDAD' && <Delivery entrega={entrega} cambiar={cambiar} tienda={tienda} perfil={perfil} cotizacion={cotizacion} cotizando={cotizando} />}
        {tipo === 'ENVIO_DEPARTAMENTAL' && <EnvioTerminal entrega={entrega} cambiar={cambiar} />}
      </motion.div>
    </div>
  )
}
