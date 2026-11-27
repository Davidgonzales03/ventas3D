import { gql } from '@apollo/client'
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react'
import { AnimatePresence, motion, useAnimate } from 'motion/react'
import {
  ArrowLeft, ArrowRight, BadgeCheck, CalendarClock, Check, CheckCircle2, CreditCard, Lock, MapPin, Minus, PackageCheck, Plus, QrCode, ShieldCheck, Smartphone, Upload, Wallet,
} from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import emblema from '@/assets/marca/emblema.webp'
import { useAuth } from '@/auth/contexto'
import { useCarrito, vaciarCarrito } from '@/carrito/carrito'
import EncabezadoPagina from '@/components/layout/EncabezadoPagina'
import CuentaRegresiva from '@/components/producto/CuentaRegresiva'
import Boton from '@/components/ui/Boton'
import TarjetaOpcion from '@/components/ui/TarjetaOpcion'
import { useConEspera } from '@/hooks/useConEspera'
import { irArriba } from '@/hooks/useScrollSuave'
import AvisoError from '@/pages/acceso/AvisoError'
import { REVISAR_CARRITO } from '@/pages/tienda/Carrito'
import { DEPARTAMENTOS } from '@/utilidades/catalogo'
import { mensajeError } from '@/utilidades/errores'
import { HORARIO_ENTREGA, TIPO_ENTREGA } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

import { DESTINOS } from './consultas'
import PasoEntrega from './PasoEntrega'

const TIENDA = gql`query TiendaPrincipal { tiendaPrincipal { nombre ubicacion latitud longitud } }`
const LIBELULA = gql`query LibelulaDisponible { libelulaDisponible }`
const COTIZAR = gql`query CotizarCheckout($envio: EnvioInput!) { cotizarEnvio(envio: $envio) { costo distanciaKm diasEstimados } }`
const PRODUCTO_PREVENTA = gql`
  query ProductoPreventa($slug: String) {
    producto(slug: $slug) { id slug nombre precioVenta imagenUrl esPreventa fechaLanzamiento marca { id nombre } }
  }
`
const CREAR_PEDIDO = gql`mutation CrearPedido($datos: PedidoInput!) { crearPedido(datos: $datos) { id codigo } }`
const CREAR_PREVENTA = gql`mutation CrearPreventa($datos: PedidoInput!) { crearPreventa(datos: $datos) { id codigo } }`
const INICIAR_COMPRA = gql`mutation IniciarCompra($datos: PedidoInput!, $preventa: Boolean) { iniciarCompra(datos: $datos, preventa: $preventa) { id } }`

const CENTRO_SANTA_CRUZ = [-17.7833, -63.1821]
const MAX_RESERVA = 5
const PASOS = [
  { titulo: 'Entrega', icono: MapPin },
  { titulo: 'Pago', icono: Wallet },
  { titulo: 'Confirmar', icono: CheckCircle2 },
]

function Pasos({ actual, irA }) {
  return (
    <ol className="mb-8 flex items-center gap-2">
      {PASOS.map(({ titulo, icono: Icono }, i) => {
        const estado = i < actual ? 'hecho' : i === actual ? 'actual' : 'pendiente'
        return (
          <li key={titulo} className="flex flex-1 items-center gap-2 last:flex-none">
            <motion.button
              type="button"
              disabled={i >= actual}
              onClick={() => irA(i)}
              animate={{ scale: estado === 'actual' ? 1.12 : 1 }}
              className={`grid size-10 shrink-0 place-items-center border-2 transition-colors enabled:cursor-pointer ${estado === 'pendiente' ? 'border-white/15 text-texto-tenue' : 'border-rojo-500 bg-rojo-500 text-white shadow-brillo'}`}
              aria-label={titulo}
            >
              {estado === 'hecho' ? <Check className="size-5" /> : <Icono className="size-5" />}
            </motion.button>
            <span className={`hidden font-display text-xs font-bold uppercase tracking-widest sm:block ${estado === 'pendiente' ? 'text-texto-tenue' : 'text-white'}`}>{titulo}</span>
            {i < PASOS.length - 1 && (
              <span className="relative h-0.5 flex-1 overflow-hidden bg-white/10">
                <motion.span className="absolute inset-y-0 left-0 bg-rojo-500" initial={false} animate={{ width: i < actual ? '100%' : '0%' }} transition={{ duration: 0.5 }} />
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function datosDeEnvio(entrega) {
  const base = { tipoEntrega: entrega.tipo, nombreReceptor: entrega.nombreReceptor.trim(), telefonoReceptor: entrega.telefonoReceptor.trim() }
  if (entrega.tipo === 'DOMICILIO_CIUDAD') {
    return {
      ...base,
      direccion: entrega.direccion.trim(),
      referencia: entrega.referencia.trim(),
      horarioPreferido: entrega.horarioPreferido,
      latitud: entrega.punto?.[0].toFixed(6),
      longitud: entrega.punto?.[1].toFixed(6),
    }
  }
  if (entrega.tipo === 'ENVIO_DEPARTAMENTAL') {
    return { ...base, terminalId: entrega.terminalId, flotaId: entrega.flotaId, ciReceptor: entrega.ciReceptor.trim() }
  }
  return base
}

/** Lo que define el costo de envío (sin los datos de quien recibe, que no lo cambian). */
function datosParaCotizar(envio) {
  const { tipoEntrega, latitud, longitud, terminalId } = envio
  return { tipoEntrega, latitud, longitud, terminalId }
}

function faltaEnEntrega(entrega) {
  if (entrega.tipo === 'DOMICILIO_CIUDAD') {
    if (!entrega.punto) return 'Marca en el mapa dónde entregamos (o usa tu ubicación).'
    if (!entrega.direccion.trim()) return 'Escribe la dirección de entrega: calle, número y barrio.'
  }
  if (entrega.tipo === 'ENVIO_DEPARTAMENTAL') {
    if (!entrega.terminalId) return 'Elige la terminal de buses donde se recogerá el pedido.'
    if (!entrega.flotaId) return 'Elige la flota que llevará tu pedido.'
  }
  if (!entrega.nombreReceptor.trim()) return entrega.tipo === 'ENVIO_DEPARTAMENTAL' ? 'Indica quién recogerá el pedido.' : 'Indica quién recibe el pedido.'
  if (!/^[67]\d{7}$/.test(entrega.telefonoReceptor.replace(/\s/g, ''))) return 'Escribe un celular válido de 8 dígitos (empieza con 6 o 7).'
  if (entrega.tipo === 'ENVIO_DEPARTAMENTAL' && !/^\d{5,10}(\s?-?\s?[A-Z0-9]{1,3})?$/.test(entrega.ciReceptor.trim())) {
    return 'Escribe el carnet (CI) de quien recoge: solo números, con complemento o expedición si tiene.'
  }
  return null
}

function ResumenCompra({ items, cotizacion, cargandoEnvio, esPreventa }) {
  const subtotal = items.reduce((total, i) => total + Number(i.subtotal), 0)
  const envio = cotizacion ? Number(cotizacion.costo) : null
  return (
    <div className="corte-diagonal border border-white/10 bg-negro-900 p-6">
      <h2 className="text-lg uppercase">{esPreventa ? 'Tu reserva' : 'Tu pedido'}</h2>
      <ul className="mt-4 max-h-72 space-y-3 overflow-y-auto pr-1" data-lenis-prevent>
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3">
            <span className="relative size-14 shrink-0 bg-negro-800">
              <img src={item.imagenUrl || emblema} alt="" className={`size-full ${item.imagenUrl ? 'object-cover' : 'object-contain p-2 opacity-30'}`} />
              <motion.span key={item.cantidad} initial={{ scale: 1.6 }} animate={{ scale: 1 }} className="absolute -top-2 -right-2 grid size-5 place-items-center rounded-full bg-rojo-500 text-[10px] font-bold">{item.cantidad}</motion.span>
            </span>
            <span className="line-clamp-2 flex-1 text-sm">{item.nombre}</span>
            <span className="text-sm font-bold">{formatoBs(item.subtotal)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
        <div className="flex justify-between"><dt className="text-texto-suave">Subtotal</dt><dd>{formatoBs(subtotal)}</dd></div>
        <div className="flex justify-between">
          <dt className="text-texto-suave">Envío{cotizacion?.distanciaKm ? ` (${Number(cotizacion.distanciaKm).toFixed(1)} km)` : ''}</dt>
          <dd>{cargandoEnvio ? <span className="animate-pulse text-texto-tenue">calculando…</span> : envio === null ? '—' : envio === 0 ? <span className="font-bold text-emerald-300">Gratis</span> : formatoBs(envio)}</dd>
        </div>
      </dl>
      <div className="mt-4 flex items-end justify-between border-t border-white/10 pt-4">
        <span className="text-sm text-texto-suave">Total</span>
        <motion.span key={subtotal + (envio ?? 0)} initial={{ scale: 1.2, color: '#ff3434' }} animate={{ scale: 1, color: '#f4f4f5' }} className="font-display text-3xl font-black">
          {formatoBs(subtotal + (envio ?? 0))}
        </motion.span>
      </div>
      {cotizacion?.diasEstimados > 0 && <p className="mt-2 text-right text-xs text-texto-tenue">Llega en {cotizacion.diasEstimados} día(s) hábil(es) aprox.</p>}
      <ul className="mt-5 space-y-1.5 border-t border-white/10 pt-4 text-xs text-texto-tenue">
        <li className="flex items-center gap-2"><ShieldCheck className="size-4 text-emerald-400" /> Productos originales con garantía</li>
        <li className="flex items-center gap-2"><Lock className="size-4 text-emerald-400" /> Pago seguro con QR del banco</li>
      </ul>
    </div>
  )
}

/** Cabecera de la reserva: producto, fecha de llegada, cantidad y qué significa reservar. */
function DatosReserva({ producto, cantidad, setCantidad }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mb-8 overflow-hidden border border-rojo-500/30 bg-gradient-to-br from-rojo-900/30 to-negro-900">
      <div className="grid gap-5 p-5 sm:grid-cols-[120px_1fr] sm:p-6">
        <img src={producto.imagenUrl || emblema} alt="" className={`mx-auto size-28 bg-negro-800 ${producto.imagenUrl ? 'object-cover' : 'object-contain p-3 opacity-40'}`} />
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-rojo-300"><CalendarClock className="size-4" /> Preventa{producto.marca ? ` · ${producto.marca.nombre}` : ''}</p>
          <p className="font-display text-xl font-bold">{producto.nombre}</p>
          {producto.fechaLanzamiento && (
            <div>
              <p className="mb-2 text-xs text-texto-suave">Llega el {new Date(`${producto.fechaLanzamiento}T00:00:00`).toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
              <CuentaRegresiva fecha={producto.fechaLanzamiento} compacto />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-sm text-texto-suave">Unidades</span>
            <div className="flex items-center border border-white/15">
              <button type="button" aria-label="Menos" disabled={cantidad <= 1} onClick={() => setCantidad(cantidad - 1)} className="grid size-10 cursor-pointer place-items-center hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30"><Minus className="size-4" /></button>
              <motion.span key={cantidad} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="w-10 text-center font-display font-bold">{cantidad}</motion.span>
              <button type="button" aria-label="Más" disabled={cantidad >= MAX_RESERVA} onClick={() => setCantidad(cantidad + 1)} className="grid size-10 cursor-pointer place-items-center hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30"><Plus className="size-4" /></button>
            </div>
            <span className="text-sm">{formatoBs(producto.precioVenta)} c/u</span>
          </div>
        </div>
      </div>
      <ul className="grid gap-px border-t border-white/10 bg-white/5 text-xs sm:grid-cols-3">
        {[
          { icono: BadgeCheck, texto: 'Pagas el total hoy y aseguras este precio' },
          { icono: PackageCheck, texto: 'Tu unidad queda apartada antes del lanzamiento' },
          { icono: CheckCircle2, texto: 'Te avisamos y enviamos apenas llegue' },
        ].map(({ icono: Icono, texto }) => (
          <li key={texto} className="flex items-center gap-2 bg-negro-900 p-3 text-texto-suave"><Icono className="size-4 shrink-0 text-rojo-400" /> {texto}</li>
        ))}
      </ul>
    </motion.div>
  )
}

function PasoPago({ metodo, setMetodo, efectivoPosible, tipoEntrega, conLibelula, esPreventa }) {
  const pasosQR = conLibelula
    ? [
        { icono: CheckCircle2, texto: 'Revisas tus datos y vas a pagar.' },
        { icono: QrCode, texto: 'Te mostramos al instante el QR por el monto exacto.' },
        { icono: Smartphone, texto: 'Lo escaneas con la app de cualquier banco (o pagas con tarjeta o Tigo Money).' },
        { icono: BadgeCheck, texto: `Al recibir el pago se registra ${esPreventa ? 'tu reserva' : 'tu pedido'} y te damos tu nota de compra.` },
      ]
    : [
        { icono: CheckCircle2, texto: `Confirmas ${esPreventa ? 'tu reserva' : 'tu pedido'} en el siguiente paso.` },
        { icono: Smartphone, texto: 'Transfieres el monto exacto desde la app de tu banco.' },
        { icono: Upload, texto: 'Subes la foto del comprobante en la página de tu pedido.' },
        { icono: BadgeCheck, texto: 'Lo verificamos y te avisamos.' },
      ]
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <TarjetaOpcion
          icono={QrCode}
          titulo={conLibelula ? 'QR, tarjeta o Tigo Money' : 'QR / transferencia'}
          texto={conLibelula ? 'Pagas en línea y se confirma al instante' : 'Transfieres y subes el comprobante'}
          activa={metodo === 'QR'}
          alElegir={() => setMetodo('QR')}
        />
        <TarjetaOpcion
          icono={Wallet}
          titulo="Efectivo"
          texto={esPreventa ? 'Pagas en la tienda para confirmar la reserva' : tipoEntrega === 'RETIRO_TIENDA' ? 'Pagas al retirar en la tienda' : 'Pagas al repartidor al recibir'}
          activa={metodo === 'EFECTIVO'}
          deshabilitada={!efectivoPosible}
          aviso={!efectivoPosible ? 'No disponible para envíos a otro departamento' : undefined}
          alElegir={() => setMetodo('EFECTIVO')}
        />
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={metodo} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="border border-white/10 bg-negro-900 p-5">
          <p className="mb-4 font-display text-sm font-bold uppercase tracking-widest text-texto-suave">¿Cómo funciona?</p>
          {metodo === 'QR' ? (
            <ol className="grid gap-4 sm:grid-cols-4">
              {pasosQR.map(({ icono: Icono, texto }, i) => (
                <motion.li key={texto} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }} className="flex gap-3 sm:flex-col">
                  <span className="relative grid size-11 shrink-0 place-items-center bg-negro-800 text-rojo-400">
                    <Icono className="size-5" />
                    <span className="absolute -top-1.5 -left-1.5 grid size-5 place-items-center rounded-full bg-rojo-500 text-[10px] font-bold text-white">{i + 1}</span>
                  </span>
                  <span className="text-sm text-texto-suave">{texto}</span>
                </motion.li>
              ))}
            </ol>
          ) : (
            <p className="flex gap-3 text-sm text-texto-suave">
              <Wallet className="size-5 shrink-0 text-rojo-400" />
              {esPreventa
                ? 'Tu reserva queda pendiente hasta que pagues en la tienda. Las unidades en preventa son limitadas: te recomendamos pagar pronto.'
                : tipoEntrega === 'RETIRO_TIENDA'
                  ? 'Preparamos tu pedido y pagas en caja al retirarlo. Lleva el código del pedido.'
                  : 'Paga al repartidor en efectivo al recibir tu pedido. Ten el monto exacto si puedes.'}
            </p>
          )}
          {metodo === 'QR' && conLibelula && (
            <p className="mt-4 flex items-center gap-2 border-t border-white/10 pt-3 text-xs text-texto-tenue"><CreditCard className="size-4" /> Pagos procesados por Libélula, la pasarela de pagos de Bolivia.</p>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

export default function Checkout() {
  const { usuario } = useAuth()
  const navigate = useNavigate()
  const cliente = useApolloClient()
  const [parametros] = useSearchParams()
  const slugPreventa = parametros.get('preventa')
  const { items: carrito } = useCarrito()
  const [formulario, animar] = useAnimate()

  const perfil = usuario?.cliente
  const [paso, setPaso] = useState(0)
  const [cantidadPreventa, setCantidadPreventa] = useState(1)
  const [metodo, setMetodo] = useState('QR')
  const [errorGeneral, setErrorGeneral] = useState('')
  // Al confirmar se vacía el carrito: evita que la página redirija al carrito vacío antes de ir al pedido
  const [finalizado, setFinalizado] = useState(false)
  const [entrega, setEntrega] = useState(() => ({
    tipo: 'RETIRO_TIENDA',
    punto: perfil?.latitud ? [Number(perfil.latitud), Number(perfil.longitud)] : null,
    direccion: perfil?.direccion ?? '',
    referencia: '',
    horarioPreferido: 'CUALQUIERA',
    departamento: perfil?.departamento && perfil.departamento !== 'SANTA_CRUZ' ? perfil.departamento : null,
    terminalId: null,
    flotaId: null,
    ciReceptor: perfil?.ci ?? '',
    nombreReceptor: perfil ? `${perfil.nombre} ${perfil.apellido}` : '',
    telefonoReceptor: perfil?.celular ?? '',
  }))
  const cambiarEntrega = (cambios) => {
    setErrorGeneral('')
    setEntrega((actual) => ({ ...actual, ...cambios }))
  }

  // Productos: el carrito (revisado en el servidor) o el producto en preventa
  const lineasCarrito = carrito.map((i) => ({ productoId: i.productoId, cantidad: i.cantidad }))
  const { data: revision } = useQuery(REVISAR_CARRITO, { variables: { lineas: lineasCarrito }, skip: Boolean(slugPreventa) || carrito.length === 0, fetchPolicy: 'network-only' })
  const { data: preventa, loading: cargandoPreventa } = useQuery(PRODUCTO_PREVENTA, { variables: { slug: slugPreventa }, skip: !slugPreventa })
  const { data: datosTienda } = useQuery(TIENDA)
  const { data: datosLibelula } = useQuery(LIBELULA)
  const { data: destinos } = useQuery(DESTINOS, { skip: entrega.tipo !== 'ENVIO_DEPARTAMENTAL' })
  const conLibelula = Boolean(datosLibelula?.libelulaDisponible)

  const productoPreventa = preventa?.producto
  const items = slugPreventa
    ? productoPreventa ? [{ id: productoPreventa.id, nombre: productoPreventa.nombre, imagenUrl: productoPreventa.imagenUrl, cantidad: cantidadPreventa, subtotal: Number(productoPreventa.precioVenta) * cantidadPreventa }] : []
    : (revision?.revisarCarrito.items ?? []).map((i) => ({ id: i.productoId, nombre: i.producto?.nombre, imagenUrl: i.producto?.imagenUrl, cantidad: i.cantidad, subtotal: i.subtotal }))
  const lineas = slugPreventa ? (productoPreventa ? [{ productoId: productoPreventa.id, cantidad: cantidadPreventa }] : []) : lineasCarrito

  // Cotización del envío en vivo
  const envio = datosDeEnvio(entrega)
  const envioCotizable = useConEspera(JSON.stringify(datosParaCotizar(envio)), 300)
  const listoParaCotizar = entrega.tipo === 'RETIRO_TIENDA' || (entrega.tipo === 'DOMICILIO_CIUDAD' && entrega.punto) || (entrega.tipo === 'ENVIO_DEPARTAMENTAL' && entrega.terminalId)
  const { data: cotizado, loading: cotizando, error: errorCotizacion } = useQuery(COTIZAR, {
    variables: { envio: JSON.parse(envioCotizable) },
    skip: !listoParaCotizar,
  })
  const cotizacion = errorCotizacion || !listoParaCotizar ? null : cotizado?.cotizarEnvio

  const [crearPedido, { loading: creandoPedido }] = useMutation(CREAR_PEDIDO)
  const [crearPreventa, { loading: creandoPreventa }] = useMutation(CREAR_PREVENTA)
  const [iniciarCompra, { loading: preparandoPago }] = useMutation(INICIAR_COMPRA)

  // Envío departamental solo con QR (no hay cobro en efectivo a distancia)
  const efectivoPosible = entrega.tipo !== 'ENVIO_DEPARTAMENTAL'
  const metodoFinal = efectivoPosible ? metodo : 'QR'

  if (!slugPreventa && carrito.length === 0 && !finalizado) return <Navigate to="/carrito" replace />
  if (slugPreventa && !cargandoPreventa && productoPreventa && !productoPreventa.esPreventa) return <Navigate to={`/producto/${slugPreventa}`} replace />

  const tienda = {
    ...datosTienda?.tiendaPrincipal,
    punto: datosTienda?.tiendaPrincipal?.latitud ? [Number(datosTienda.tiendaPrincipal.latitud), Number(datosTienda.tiendaPrincipal.longitud)] : CENTRO_SANTA_CRUZ,
  }
  const terminal = destinos?.terminales.find((t) => t.id === entrega.terminalId)
  const flota = terminal?.flotas.find((f) => f.id === entrega.flotaId)

  function sacudir(mensaje) {
    setErrorGeneral(mensaje)
    animar(formulario.current, { x: [0, -12, 10, -6, 4, 0] }, { duration: 0.45 })
    irArriba()
  }

  function irA(nuevo) {
    setErrorGeneral('')
    setPaso(nuevo)
    irArriba()
  }

  function avanzar() {
    if (paso === 0) {
      const falta = faltaEnEntrega(entrega)
      if (falta) return sacudir(falta)
      if (errorCotizacion) return sacudir(mensajeError(errorCotizacion))
      if (!cotizacion) return sacudir('Espera a que se calcule el costo de envío.')
    }
    irA(paso + 1)
  }

  async function confirmar() {
    setErrorGeneral('')
    const datos = { lineas, envio, metodoPago: metodoFinal }
    try {
      if (metodoFinal === 'QR' && conLibelula) {
        // Primero se paga: el pedido (o la reserva) se registra recién cuando llega el pago
        const { data } = await iniciarCompra({ variables: { datos, preventa: Boolean(slugPreventa) } })
        navigate(`/pagar/${data.iniciarCompra.id}`)
        return
      }
      if (slugPreventa) {
        const { data } = await crearPreventa({ variables: { datos } })
        toast.success('¡Reserva registrada!', { description: `Preventa ${data.crearPreventa.codigo}` })
        navigate(`/mi-cuenta/preventas/${data.crearPreventa.id}`, { replace: true, state: { nuevo: true } })
      } else {
        const { data } = await crearPedido({ variables: { datos } })
        setFinalizado(true)
        vaciarCarrito()
        toast.success('¡Pedido registrado!', { description: `Pedido ${data.crearPedido.codigo}` })
        navigate(`/mi-cuenta/pedidos/${data.crearPedido.id}`, { replace: true, state: { nuevo: true } })
      }
      // El stock cambió: los listados de productos se vuelven a pedir al servidor
      cliente.cache.evict({ fieldName: 'productos' })
      cliente.cache.gc()
    } catch (error) {
      sacudir(mensajeError(error))
    }
  }

  const lugar = {
    RETIRO_TIENDA: `${tienda.nombre ?? 'Tienda'} · ${tienda.ubicacion ?? ''}`,
    DOMICILIO_CIUDAD: `${entrega.direccion}${entrega.referencia ? ` (${entrega.referencia})` : ''} · ${HORARIO_ENTREGA[entrega.horarioPreferido]}`,
    ENVIO_DEPARTAMENTAL: terminal ? `${terminal.nombre}, ${terminal.ciudad} (${DEPARTAMENTOS[terminal.departamento]}) · por ${flota?.nombre ?? '—'}` : '—',
  }[entrega.tipo]
  const resumen = [
    { titulo: TIPO_ENTREGA[entrega.tipo], texto: lugar, a: 0 },
    {
      titulo: entrega.tipo === 'ENVIO_DEPARTAMENTAL' ? 'Recoge' : entrega.tipo === 'RETIRO_TIENDA' ? 'Retira' : 'Recibe',
      texto: `${entrega.nombreReceptor} · ${entrega.telefonoReceptor}${entrega.tipo === 'ENVIO_DEPARTAMENTAL' ? ` · CI ${entrega.ciReceptor}` : ''}`,
      a: 0,
    },
    {
      titulo: 'Pago',
      texto: metodoFinal === 'QR'
        ? (conLibelula ? 'QR, tarjeta o Tigo Money: te mostramos el QR y, al recibir el pago, se registra tu compra' : 'Transferencia: al confirmar te mostramos dónde subir el comprobante')
        : 'Efectivo',
      a: 1,
    },
  ]
  const textoConfirmar = metodoFinal === 'QR'
    ? (conLibelula ? 'Ir a pagar' : slugPreventa ? 'Reservar y pagar' : 'Confirmar y pagar')
    : (slugPreventa ? 'Confirmar reserva' : 'Confirmar pedido')

  return (
    <>
      <EncabezadoPagina etiqueta={slugPreventa ? 'Preventa' : 'Checkout'} titulo={slugPreventa ? 'Reservar' : 'Finalizar compra'} />
      <section className="contenedor py-10">
        <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
          <div ref={formulario} className="min-w-0">
            <Pasos actual={paso} irA={irA} />
            <AvisoError mensaje={errorGeneral} />
            <AnimatePresence mode="wait">
              <motion.div key={paso} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.35 }}>
                {paso === 0 && (
                  <>
                    {slugPreventa && productoPreventa && <DatosReserva producto={productoPreventa} cantidad={cantidadPreventa} setCantidad={setCantidadPreventa} />}
                    <PasoEntrega entrega={entrega} cambiar={cambiarEntrega} tienda={tienda} perfil={perfil} cotizacion={cotizacion} cotizando={cotizando} />
                    {errorCotizacion && listoParaCotizar && <p className="mt-4 border-l-4 border-amber-400 bg-amber-400/5 p-3 text-sm text-amber-200">{mensajeError(errorCotizacion)}</p>}
                  </>
                )}

                {paso === 1 && (
                  <PasoPago metodo={metodoFinal} setMetodo={setMetodo} efectivoPosible={efectivoPosible} tipoEntrega={entrega.tipo} conLibelula={conLibelula} esPreventa={Boolean(slugPreventa)} />
                )}

                {paso === 2 && (
                  <div className="space-y-4">
                    {resumen.map(({ titulo, texto, a }, i) => (
                      <motion.div key={titulo} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 }} className="flex items-start justify-between gap-4 border border-white/10 bg-negro-900 p-4">
                        <div className="min-w-0">
                          <p className="text-xs uppercase tracking-widest text-texto-tenue">{titulo}</p>
                          <p className="mt-1 text-sm break-words">{texto}</p>
                        </div>
                        <button onClick={() => irA(a)} className="shrink-0 cursor-pointer text-xs text-rojo-400 hover:underline">Cambiar</button>
                      </motion.div>
                    ))}
                    {slugPreventa && <p className="text-xs text-texto-tenue">La preventa se paga completa. Te avisaremos cuando el producto llegue.</p>}
                    <p className="text-xs text-texto-tenue">Al confirmar aceptas que los datos de entrega son correctos.</p>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
              {paso > 0 ? (
                <Boton variante="fantasma" onClick={() => irA(paso - 1)}><ArrowLeft className="size-4" /> Atrás</Boton>
              ) : (
                <Link to={slugPreventa ? `/producto/${slugPreventa}` : '/carrito'} className="flex items-center gap-2 text-sm text-texto-suave hover:text-white"><ArrowLeft className="size-4" /> {slugPreventa ? 'Volver al producto' : 'Volver al carrito'}</Link>
              )}
              {paso < 2 ? (
                <Boton tamano="lg" onClick={avanzar}>Continuar <ArrowRight className="size-5" /></Boton>
              ) : (
                <Boton tamano="lg" cargando={creandoPedido || creandoPreventa || preparandoPago} onClick={confirmar}>
                  {metodoFinal === 'QR' ? <QrCode className="size-5" /> : <CheckCircle2 className="size-5" />} {textoConfirmar}
                </Boton>
              )}
            </div>
          </div>

          <aside className="lg:sticky lg:top-28 lg:self-start">
            <ResumenCompra items={items} cotizacion={cotizacion} cargandoEnvio={cotizando} esPreventa={Boolean(slugPreventa)} />
          </aside>
        </div>
      </section>
    </>
  )
}
