import { gql } from '@apollo/client'
import { useApolloClient, useQuery } from '@apollo/client/react'
import { AnimatePresence, motion } from 'motion/react'
import { Bike, Calculator, Clock, MapPin, Package, QrCode, Store, Truck, Wallet } from 'lucide-react'
import { useState } from 'react'

import { Aparecer, Escalonado, ItemEscalonado } from '@/components/animacion/Aparecer'
import EncabezadoPagina from '@/components/layout/EncabezadoPagina'
import Boton from '@/components/ui/Boton'
import { DEPARTAMENTOS } from '@/utilidades/catalogo'
import { mensajeError } from '@/utilidades/errores'
import { formatoBs } from '@/utilidades/formato'

const TARIFAS = gql`
  query Tarifas {
    tarifasDepartamento { id departamento costo diasEstimados }
    tarifasDistancia { id kmDesde kmHasta costo }
  }
`

const COTIZAR = gql`
  query CotizarEnvio($envio: EnvioInput!) {
    cotizarEnvio(envio: $envio) { costo diasEstimados }
  }
`

const FORMAS = [
  { icono: Store, titulo: 'Retiro en tienda', precio: 'Gratis', texto: '4to anillo, Santa Cruz de la Sierra. Te avisamos cuando esté listo.' },
  { icono: Bike, titulo: 'Delivery en Santa Cruz', precio: 'Según distancia', texto: 'Marcas tu ubicación en el mapa al comprar y calculamos el costo.' },
  { icono: Truck, titulo: 'Envío departamental', precio: 'Tarifa fija', texto: 'Enviamos por transportadora a los 9 departamentos con número de guía.' },
]

/** Tramos de distancia como anillos concéntricos que se dibujan alrededor de la tienda. */
function AnillosDistancia({ tramos }) {
  const maximo = Math.max(...tramos.map((t) => Number(t.kmHasta)), 1)
  return (
    <div className="grid items-center gap-10 lg:grid-cols-2">
      <div className="relative mx-auto aspect-square w-full max-w-md">
        <svg viewBox="-110 -110 220 220" className="size-full" role="img" aria-label="Costo de delivery por distancia desde la tienda">
          {[...tramos].reverse().map((tramo, i) => {
            const radio = (Number(tramo.kmHasta) / maximo) * 100
            return (
              <g key={tramo.id}>
                <motion.circle
                  r={radio}
                  fill={`rgb(227 20 28 / ${0.05 + i * 0.03})`}
                  stroke="rgb(227 20 28 / 0.6)"
                  strokeWidth="0.6"
                  strokeDasharray="2 2"
                  initial={{ scale: 0, opacity: 0 }}
                  whileInView={{ scale: 1, opacity: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.15 * (tramos.length - i), duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                />
                <motion.text
                  y={-radio + 7}
                  textAnchor="middle"
                  className="fill-white font-display text-[6px] font-bold"
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.3 + 0.15 * (tramos.length - i) }}
                >
                  {Number(tramo.kmHasta)} km
                </motion.text>
              </g>
            )
          })}
          {/* Radar que barre los anillos */}
          <motion.line x1="0" y1="0" x2="0" y2="-100" stroke="rgb(255 52 52 / 0.7)" strokeWidth="0.8" animate={{ rotate: 360 }} transition={{ duration: 6, repeat: Infinity, ease: 'linear' }} style={{ originX: '0px', originY: '0px' }} />
          <motion.circle r="5" className="fill-rojo-500" animate={{ r: [5, 8, 5] }} transition={{ duration: 1.8, repeat: Infinity }} />
        </svg>
        <span className="absolute top-1/2 left-1/2 mt-4 -translate-x-1/2 font-display text-[10px] font-bold uppercase tracking-widest text-white">Tienda</span>
      </div>
      <Escalonado className="space-y-3">
        {tramos.map((tramo) => (
          <ItemEscalonado key={tramo.id}>
            <motion.div whileHover={{ x: 10 }} className="flex items-center justify-between border-l-4 border-rojo-500 bg-negro-850 px-5 py-4">
              <span className="flex items-center gap-3 text-sm text-texto-suave"><MapPin className="size-4 text-rojo-400" /> De {Number(tramo.kmDesde)} a {Number(tramo.kmHasta)} km</span>
              <span className="font-display text-xl font-black">{formatoBs(tramo.costo)}</span>
            </motion.div>
          </ItemEscalonado>
        ))}
        <p className="pt-2 text-xs text-texto-tenue">La distancia se calcula desde la tienda hasta el punto que marques en el mapa al finalizar tu compra.</p>
      </Escalonado>
    </div>
  )
}

function Cotizador() {
  const cliente = useApolloClient()
  const [departamento, setDepartamento] = useState('LA_PAZ')
  const [ciudad, setCiudad] = useState('')
  const [estado, setEstado] = useState({ cargando: false })

  async function cotizar(evento) {
    evento.preventDefault()
    setEstado({ cargando: true })
    try {
      const { data } = await cliente.query({
        query: COTIZAR,
        variables: { envio: { tipoEntrega: 'ENVIO_DEPARTAMENTAL', departamento, ciudad: ciudad.trim() || DEPARTAMENTOS[departamento] } },
        fetchPolicy: 'network-only',
      })
      setEstado({ resultado: data.cotizarEnvio })
    } catch (error) {
      setEstado({ error: mensajeError(error) })
    }
  }

  return (
    <form onSubmit={cotizar} className="corte-diagonal border border-white/10 bg-negro-900 p-6 sm:p-8">
      <h3 className="flex items-center gap-2 font-display text-lg uppercase"><Calculator className="size-5 text-rojo-400" /> Cotiza tu envío</h3>
      <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <select value={departamento} onChange={(e) => setDepartamento(e.target.value)} aria-label="Departamento" className="h-12 cursor-pointer border border-white/10 bg-negro-950 px-4 text-sm outline-none focus:border-rojo-500">
          {Object.entries(DEPARTAMENTOS).map(([valor, nombre]) => <option key={valor} value={valor}>{nombre}</option>)}
        </select>
        <input value={ciudad} onChange={(e) => setCiudad(e.target.value)} placeholder="Ciudad (opcional)" aria-label="Ciudad" className="h-12 border border-white/10 bg-negro-950 px-4 text-sm outline-none focus:border-rojo-500" />
        <Boton type="submit" cargando={estado.cargando}>Calcular</Boton>
      </div>
      <AnimatePresence mode="wait">
        {estado.resultado && (
          <motion.div key="ok" initial={{ opacity: 0, y: 10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} className="mt-5 flex flex-wrap items-center justify-between gap-3 bg-rojo-500/10 p-4">
            <span className="text-sm text-texto-suave">Envío a {ciudad.trim() || DEPARTAMENTOS[departamento]}</span>
            <span className="flex items-center gap-4">
              <span className="flex items-center gap-1.5 text-sm"><Clock className="size-4 text-rojo-400" /> {estado.resultado.diasEstimados} día(s)</span>
              <span className="font-display text-2xl font-black">{formatoBs(estado.resultado.costo)}</span>
            </span>
          </motion.div>
        )}
        {estado.error && (
          <motion.p key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-5 text-sm text-rojo-300">{estado.error}</motion.p>
        )}
      </AnimatePresence>
    </form>
  )
}

export default function Envios() {
  const { data } = useQuery(TARIFAS)
  const departamentos = [...(data?.tarifasDepartamento ?? [])].sort((a, b) => Number(a.costo) - Number(b.costo))
  const tramos = data?.tarifasDistancia ?? []

  return (
    <>
      <EncabezadoPagina etiqueta="Entregas" titulo="Envíos y tarifas" texto="Retira gratis en tienda, recibe en tu casa en Santa Cruz o te lo enviamos a cualquier departamento de Bolivia." />

      <section className="contenedor py-14">
        <Escalonado className="grid gap-4 md:grid-cols-3" intervalo={0.12}>
          {FORMAS.map(({ icono: Icono, titulo, precio, texto }) => (
            <ItemEscalonado key={titulo}>
              <motion.div whileHover={{ y: -8, rotate: -0.5 }} className="corte-diagonal group h-full border border-white/5 bg-negro-850 p-6 transition-colors hover:border-rojo-500/50">
                <motion.span whileHover={{ scale: 1.15, rotate: -8 }} className="grid size-14 place-items-center bg-rojo-500 text-white shadow-brillo"><Icono className="size-7" /></motion.span>
                <h2 className="mt-5 text-xl uppercase">{titulo}</h2>
                <p className="mt-1 font-display text-sm font-bold text-rojo-400">{precio}</p>
                <p className="mt-3 text-sm text-texto-suave">{texto}</p>
              </motion.div>
            </ItemEscalonado>
          ))}
        </Escalonado>
      </section>

      {tramos.length > 0 && (
        <section className="contenedor py-10">
          <Aparecer><h2 className="mb-10 text-3xl uppercase sm:text-4xl">Delivery en <span className="text-rojo-500">Santa Cruz</span></h2></Aparecer>
          <AnillosDistancia tramos={tramos} />
        </section>
      )}

      <section className="contenedor py-14">
        <Aparecer><h2 className="mb-10 text-3xl uppercase sm:text-4xl">Envíos a <span className="text-rojo-500">toda Bolivia</span></h2></Aparecer>
        <Escalonado className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" intervalo={0.05}>
          {departamentos.map((tarifa) => (
            <ItemEscalonado key={tarifa.id}>
              <motion.div whileHover={{ scale: 1.05, y: -4 }} className="relative overflow-hidden border border-white/5 bg-negro-850 p-4 transition-colors hover:border-rojo-500/50">
                <Package aria-hidden className="absolute -right-3 -bottom-3 size-16 text-white/[0.04]" />
                <p className="font-display text-sm font-bold uppercase">{DEPARTAMENTOS[tarifa.departamento]}</p>
                <p className="mt-2 font-display text-2xl font-black text-rojo-400">{formatoBs(tarifa.costo)}</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-texto-tenue"><Clock className="size-3" /> {tarifa.diasEstimados} día(s)</p>
              </motion.div>
            </ItemEscalonado>
          ))}
        </Escalonado>
        <p className="mt-4 text-xs text-texto-tenue">Santa Cruz: aplica a otras ciudades del departamento (Montero, Warnes, etc.).</p>
        <Aparecer className="mt-10"><Cotizador /></Aparecer>
      </section>

      <section className="contenedor py-10">
        <Aparecer className="grid gap-4 sm:grid-cols-2">
          {[
            { icono: QrCode, titulo: 'Pago con QR', texto: 'Pagas al confirmar el pedido y subes tu comprobante. Tienes 24 horas.' },
            { icono: Wallet, titulo: 'Pago en efectivo', texto: 'Al retirar en tienda o al recibir tu pedido en Santa Cruz.' },
          ].map(({ icono: Icono, titulo, texto }) => (
            <div key={titulo} className="flex gap-4 border border-white/5 bg-negro-900 p-5">
              <Icono className="size-8 shrink-0 text-rojo-400" />
              <div><h3 className="font-display font-bold uppercase">{titulo}</h3><p className="mt-1 text-sm text-texto-suave">{texto}</p></div>
            </div>
          ))}
        </Aparecer>
      </section>
    </>
  )
}
