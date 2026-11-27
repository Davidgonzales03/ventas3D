import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion, useAnimate } from 'motion/react'
import { CalendarClock, CheckCircle2, Circle, Home, IdCard, KeyRound, Lock, Mail, MapPin, Package, Phone, Save, ShieldCheck, User } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { guardarSesion } from '@/apollo/sesion'
import { CAMPOS_USUARIO, useAuth } from '@/auth/contexto'
import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import { DEPARTAMENTOS } from '@/utilidades/catalogo'
import { mensajeError } from '@/utilidades/errores'

const MapaUbicacion = lazy(() => import('@/pages/tienda/checkout/MapaUbicacion'))

const ACTUALIZAR = gql`mutation ActualizarMiPerfil($datos: PerfilClienteInput!) { actualizarMiPerfil(datos: $datos) { ${CAMPOS_USUARIO} } }`
const CAMBIAR_PASSWORD = gql`mutation CambiarPassword($actual: String!, $nueva: String!) { cambiarPassword(actual: $actual, nueva: $nueva) { access refresh } }`
const RESUMEN = gql`
  query ResumenMiCuenta {
    tiendaPrincipal { nombre latitud longitud }
    misPedidos { totalCount }
    misPreventas { totalCount }
  }
`

const CENTRO_SANTA_CRUZ = [-17.7833, -63.1821]

function Seccion({ titulo, icono: Icono, children, retraso = 0, className = '' }) {
  return (
    <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: retraso }} className={`border border-white/5 bg-negro-850 p-5 sm:p-7 ${className}`}>
      <h2 className="mb-6 flex items-center gap-3 font-display text-lg font-black uppercase"><Icono className="size-5 text-rojo-400" /> {titulo}</h2>
      {children}
    </motion.section>
  )
}

/** Qué le falta al perfil para comprar sin volver a escribir datos. */
function pendientes(cliente) {
  return [
    { listo: Boolean(cliente?.nombre && cliente?.apellido), texto: 'Nombre y apellido' },
    { listo: Boolean(cliente?.ci), texto: 'Carnet de identidad' },
    { listo: Boolean(cliente?.celular), texto: 'Celular' },
    { listo: Boolean(cliente?.direccion), texto: 'Dirección de entrega' },
    { listo: Boolean(cliente?.latitud), texto: 'Ubicación en el mapa' },
  ]
}

function Encabezado({ usuario, resumen }) {
  const cliente = usuario?.cliente
  const iniciales = `${cliente?.nombre?.[0] ?? ''}${cliente?.apellido?.[0] ?? ''}`.toUpperCase() || 'E'
  const lista = pendientes(cliente)
  const porcentaje = Math.round((lista.filter((p) => p.listo).length / lista.length) * 100)
  const estadisticas = [
    { icono: Package, valor: resumen?.misPedidos.totalCount, texto: 'Pedidos', a: '/mi-cuenta/pedidos' },
    { icono: CalendarClock, valor: resumen?.misPreventas.totalCount, texto: 'Reservas', a: '/mi-cuenta/preventas' },
  ]
  return (
    <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="corte-diagonal relative overflow-hidden border border-rojo-500/20 bg-gradient-to-br from-rojo-900/30 via-negro-850 to-negro-900 p-5 sm:p-7">
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-rojo-500/10 blur-3xl" />
      <div className="relative grid gap-6 lg:grid-cols-[auto_1fr_auto] lg:items-center">
        <div className="flex items-center gap-5">
          <div className="relative grid size-20 shrink-0 place-items-center sm:size-24">
            <motion.span aria-hidden className="absolute inset-0 rounded-full border-2 border-dashed border-rojo-500/60" animate={{ rotate: 360 }} transition={{ duration: 18, repeat: Infinity, ease: 'linear' }} />
            <span className="grid size-[84%] place-items-center rounded-full bg-gradient-to-br from-rojo-500 to-rojo-800 font-display text-2xl font-black shadow-brillo sm:text-3xl">{iniciales}</span>
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-black uppercase sm:text-2xl">{cliente ? `${cliente.nombre} ${cliente.apellido}` : usuario?.nombreCompleto}</p>
            <p className="flex items-center gap-2 truncate text-sm text-texto-suave"><Mail className="size-4 shrink-0" /> {usuario?.correo || usuario?.username}</p>
            {cliente?.ciudad && <p className="flex items-center gap-2 text-sm text-texto-tenue"><MapPin className="size-4 shrink-0" /> {cliente.ciudad}, {DEPARTAMENTOS[cliente.departamento]}</p>}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="uppercase tracking-widest text-texto-suave">Perfil completo</span>
            <span className="font-display font-bold">{porcentaje}%</span>
          </div>
          <div className="h-2 overflow-hidden bg-white/10">
            <motion.div className="h-full bg-gradient-to-r from-rojo-600 to-rojo-400 shadow-brillo" initial={{ width: 0 }} animate={{ width: `${porcentaje}%` }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} />
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {lista.map(({ listo, texto }) => (
              <li key={texto} className={`flex items-center gap-1 ${listo ? 'text-emerald-300' : 'text-texto-tenue'}`}>
                {listo ? <CheckCircle2 className="size-3.5" /> : <Circle className="size-3.5" />} {texto}
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {estadisticas.map(({ icono: Icono, valor, texto, a }, i) => (
            <motion.div key={texto} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2 + i * 0.1 }}>
              <Link to={a} className="block min-w-28 border border-white/10 bg-negro-900/70 p-4 text-center transition-colors hover:border-rojo-500/60">
                <Icono className="mx-auto size-5 text-rojo-400" />
                <p className="mt-1 font-display text-2xl font-black">{valor ?? '—'}</p>
                <p className="text-[11px] uppercase tracking-widest text-texto-tenue">{texto}</p>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </motion.section>
  )
}

function useGuardarPerfil() {
  const [actualizar, { loading }] = useMutation(ACTUALIZAR)
  async function guardar(datos, mensaje) {
    try {
      await actualizar({ variables: { datos } })
      toast.success(mensaje)
      return true
    } catch (error) {
      toast.error(mensajeError(error))
      return false
    }
  }
  return [guardar, loading]
}

function DatosPersonales({ cliente }) {
  const [datos, setDatos] = useState(() => ({
    nombre: cliente?.nombre ?? '', apellido: cliente?.apellido ?? '', ci: cliente?.ci ?? '', celular: cliente?.celular ?? '',
  }))
  const [errores, setErrores] = useState({})
  const [guardar, guardando] = useGuardarPerfil()
  const cambiar = (campo, limpiar = (v) => v) => (e) => setDatos((d) => ({ ...d, [campo]: limpiar(e.target.value) }))

  async function enviar(evento) {
    evento.preventDefault()
    const faltan = {}
    if (!datos.nombre.trim()) faltan.nombre = 'Escribe tu nombre'
    if (!datos.apellido.trim()) faltan.apellido = 'Escribe tu apellido'
    if (datos.celular && !/^[67]\d{7}$/.test(datos.celular)) faltan.celular = '8 dígitos, empieza con 6 o 7'
    if (datos.ci && !/^\d{5,10}(\s?-?\s?[A-Z0-9]{1,3})?$/.test(datos.ci.trim())) faltan.ci = 'Solo números, con complemento si tiene'
    setErrores(faltan)
    if (Object.keys(faltan).length) return
    await guardar(Object.fromEntries(Object.entries(datos).map(([k, v]) => [k, v.trim()])), 'Datos actualizados')
  }

  return (
    <form onSubmit={enviar} className="grid gap-4 sm:grid-cols-2">
      <Campo etiqueta="Nombre" icono={User} value={datos.nombre} onChange={cambiar('nombre')} error={errores.nombre} autoComplete="given-name" />
      <Campo etiqueta="Apellido" value={datos.apellido} onChange={cambiar('apellido')} error={errores.apellido} autoComplete="family-name" />
      <Campo etiqueta="Carnet de identidad" icono={IdCard} value={datos.ci} onChange={cambiar('ci', (v) => v.toUpperCase())} error={errores.ci} ayuda="Lo pedimos para facturar y recoger envíos en terminal." />
      <Campo etiqueta="Celular" icono={Phone} tipo="tel" inputMode="numeric" maxLength={8} value={datos.celular} onChange={cambiar('celular', (v) => v.replace(/\D/g, ''))} error={errores.celular} autoComplete="tel-national" />
      <div className="sm:col-span-2">
        <Boton type="submit" cargando={guardando}><Save className="size-4" /> Guardar datos</Boton>
      </div>
    </form>
  )
}

function DireccionEntrega({ cliente, tienda }) {
  const [datos, setDatos] = useState(() => ({
    departamento: cliente?.departamento || 'SANTA_CRUZ',
    ciudad: cliente?.ciudad ?? '',
    direccion: cliente?.direccion ?? '',
    punto: cliente?.latitud ? [Number(cliente.latitud), Number(cliente.longitud)] : null,
  }))
  const [guardar, guardando] = useGuardarPerfil()
  const cambiar = (cambios) => setDatos((d) => ({ ...d, ...cambios }))
  const enSantaCruz = datos.departamento === 'SANTA_CRUZ'

  async function enviar(evento) {
    evento.preventDefault()
    if (!datos.direccion.trim()) return toast.error('Escribe tu dirección: calle, número y barrio.')
    await guardar({
      departamento: datos.departamento,
      ciudad: datos.ciudad.trim(),
      direccion: datos.direccion.trim(),
      ...(enSantaCruz && datos.punto ? { latitud: datos.punto[0].toFixed(6), longitud: datos.punto[1].toFixed(6) } : {}),
    }, 'Dirección guardada: la usaremos en tus próximas compras')
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <select
          value={datos.departamento}
          onChange={(e) => cambiar({ departamento: e.target.value })}
          aria-label="Departamento"
          className="h-14 cursor-pointer border border-white/10 bg-negro-900 px-4 text-sm outline-none focus:border-rojo-500"
        >
          {Object.entries(DEPARTAMENTOS).map(([valor, nombre]) => <option key={valor} value={valor}>{nombre}</option>)}
        </select>
        <Campo etiqueta="Ciudad" value={datos.ciudad} onChange={(e) => cambiar({ ciudad: e.target.value })} />
        <Campo className="sm:col-span-2" etiqueta="Dirección (calle, número, barrio)" icono={Home} value={datos.direccion} onChange={(e) => cambiar({ direccion: e.target.value })} />
      </div>
      {enSantaCruz ? (
        <>
          <p className="text-sm text-texto-suave">Marca tu casa en el mapa para que el delivery calcule el costo al instante.</p>
          <Suspense fallback={<div className="h-72 animate-pulse bg-negro-900 sm:h-80" />}>
            <MapaUbicacion tienda={tienda} punto={datos.punto} alElegir={(punto) => cambiar({ punto })} />
          </Suspense>
        </>
      ) : (
        <p className="border-l-4 border-sky-400/60 bg-sky-400/5 p-3 text-sm text-texto-suave">Para tu departamento enviamos a la terminal de buses: la eliges al comprar.</p>
      )}
      <Boton type="submit" cargando={guardando}><MapPin className="size-4" /> Guardar dirección</Boton>
    </form>
  )
}

/** Puntaje simple de la contraseña (0 a 4) para la barra de fortaleza. */
function fortaleza(clave) {
  if (!clave) return 0
  return [clave.length >= 8, /[A-Z]/.test(clave) && /[a-z]/.test(clave), /\d/.test(clave), /[^A-Za-z0-9]/.test(clave) || clave.length >= 12].filter(Boolean).length
}
const NIVELES = [
  { texto: '', color: 'bg-white/10' },
  { texto: 'Débil', color: 'bg-rojo-500' },
  { texto: 'Regular', color: 'bg-amber-400' },
  { texto: 'Buena', color: 'bg-lime-400' },
  { texto: 'Excelente', color: 'bg-emerald-400' },
]

function CambiarPassword() {
  const [claves, setClaves] = useState({ actual: '', nueva: '', repetir: '' })
  const [errores, setErrores] = useState({})
  const [cambiarPassword, { loading }] = useMutation(CAMBIAR_PASSWORD)
  const [alcance, animar] = useAnimate()
  const cambiar = (campo) => (e) => setClaves((c) => ({ ...c, [campo]: e.target.value }))
  const nivel = fortaleza(claves.nueva)

  async function guardar(evento) {
    evento.preventDefault()
    const faltan = {}
    if (!claves.actual) faltan.actual = 'Escribe tu contraseña actual'
    if (claves.nueva.length < 8) faltan.nueva = 'Mínimo 8 caracteres'
    if (claves.repetir !== claves.nueva) faltan.repetir = 'No coincide'
    setErrores(faltan)
    if (Object.keys(faltan).length) return
    try {
      const { data } = await cambiarPassword({ variables: { actual: claves.actual, nueva: claves.nueva } })
      // Los tokens anteriores dejan de servir: guardamos los nuevos
      guardarSesion(data.cambiarPassword)
      setClaves({ actual: '', nueva: '', repetir: '' })
      animar(alcance.current, { scale: [1, 1.02, 1] }, { duration: 0.4 })
      toast.success('Contraseña actualizada')
    } catch (error) {
      setErrores({ actual: mensajeError(error) })
    }
  }

  return (
    <form ref={alcance} onSubmit={guardar} className="space-y-4">
      <Campo etiqueta="Contraseña actual" icono={Lock} tipo="password" autoComplete="current-password" value={claves.actual} onChange={cambiar('actual')} error={errores.actual} />
      <Campo etiqueta="Contraseña nueva" icono={KeyRound} tipo="password" autoComplete="new-password" value={claves.nueva} onChange={cambiar('nueva')} error={errores.nueva} />
      {claves.nueva && (
        <div className="space-y-1">
          <div className="grid grid-cols-4 gap-1">
            {[1, 2, 3, 4].map((n) => (
              <motion.span key={n} className={`h-1.5 ${n <= nivel ? NIVELES[nivel].color : 'bg-white/10'}`} initial={false} animate={{ scaleX: n <= nivel ? 1 : 0.6 }} />
            ))}
          </div>
          <p className="text-right text-xs text-texto-tenue">{NIVELES[nivel].texto}</p>
        </div>
      )}
      <Campo etiqueta="Repite la contraseña nueva" icono={KeyRound} tipo="password" autoComplete="new-password" value={claves.repetir} onChange={cambiar('repetir')} error={errores.repetir} />
      <Boton type="submit" variante="contorno" cargando={loading} className="w-full">Cambiar contraseña</Boton>
    </form>
  )
}

export default function Perfil() {
  const { usuario } = useAuth()
  const { data } = useQuery(RESUMEN, { fetchPolicy: 'cache-and-network' })
  const tienda = data?.tiendaPrincipal?.latitud ? [Number(data.tiendaPrincipal.latitud), Number(data.tiendaPrincipal.longitud)] : CENTRO_SANTA_CRUZ
  const cliente = usuario?.cliente
  return (
    <div className="space-y-6">
      <Encabezado usuario={usuario} resumen={data} />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Seccion titulo="Mis datos" icono={User} retraso={0.05}>
            <DatosPersonales cliente={cliente} />
          </Seccion>
          <Seccion titulo="Dirección de entrega" icono={Home} retraso={0.1}>
            <DireccionEntrega cliente={cliente} tienda={tienda} />
          </Seccion>
        </div>
        <Seccion titulo="Seguridad" icono={ShieldCheck} retraso={0.15} className="lg:self-start">
          <p className="mb-5 text-sm text-texto-suave">Cuenta: <b className="text-white">{usuario?.correo || usuario?.username}</b></p>
          <CambiarPassword />
        </Seccion>
      </div>
    </div>
  )
}
