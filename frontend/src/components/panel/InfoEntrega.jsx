import { Building2, Bus, CalendarDays, Camera, Clock, ExternalLink, IdCard, MapPin, Navigation, Phone, Signpost, Truck, User } from 'lucide-react'

import Seguimiento from '@/components/pedido/Seguimiento'
import Insignia from '@/components/ui/Insignia'
import { DEPARTAMENTOS } from '@/utilidades/catalogo'
import { ESTADO_ENTREGA, fechaHora, HORARIO_ENTREGA, TIPO_ENTREGA } from '@/utilidades/estados'

function Foto({ url, texto }) {
  if (!url) return null
  return (
    <a href={url} target="_blank" rel="noreferrer" className="group relative block overflow-hidden border border-white/10">
      {/\.pdf$/i.test(url)
        ? <span className="flex h-24 items-center justify-center gap-2 text-xs text-texto-suave"><ExternalLink className="size-4" /> {texto}</span>
        : <img src={url} alt={texto} className="h-24 w-full object-cover transition-transform duration-500 group-hover:scale-110" />}
      <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-black/70 px-2 py-1 text-[10px] uppercase tracking-wider"><Camera className="size-3" /> {texto}</span>
    </a>
  )
}

/** Datos de la entrega para el personal: destino (con enlace a Google Maps), receptor, repartidor, fotos y seguimiento. */
export default function InfoEntrega({ entrega, conSeguimiento = true }) {
  const conUbicacion = entrega.latitud && entrega.longitud
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-semibold"><Truck className="size-4 text-rojo-400" /> {TIPO_ENTREGA[entrega.tipoEntrega]}</span>
        <Insignia estado={ESTADO_ENTREGA[entrega.estado]} />
      </div>
      <ul className="space-y-2.5 text-sm">
        {entrega.terminal && (
          <li className="flex gap-3">
            <Building2 className="mt-0.5 size-4 shrink-0 text-texto-tenue" />
            <span>
              <b>{entrega.terminal.nombre}</b> · {entrega.terminal.ciudad}, {DEPARTAMENTOS[entrega.departamentoEnvio]}
              {entrega.terminal.direccion && <span className="block text-xs text-texto-tenue">{entrega.terminal.direccion}</span>}
            </span>
          </li>
        )}
        {entrega.flota && (
          <li className="flex gap-3">
            <Bus className="mt-0.5 size-4 shrink-0 text-texto-tenue" />
            <span>Despachar por <b>{entrega.flota.nombre}</b>{entrega.flota.telefono && <> · <a href={`tel:${entrega.flota.telefono}`} className="hover:text-rojo-300">{entrega.flota.telefono}</a></>}</span>
          </li>
        )}
        {entrega.tipoEntrega !== 'RETIRO_TIENDA' && !entrega.terminal && (
          <li className="flex gap-3">
            <MapPin className="mt-0.5 size-4 shrink-0 text-texto-tenue" />
            <span>
              {entrega.direccionEnvio}
              {entrega.tipoEntrega === 'ENVIO_DEPARTAMENTAL' && ` · ${entrega.ciudadEnvio}, ${DEPARTAMENTOS[entrega.departamentoEnvio]}`}
              {entrega.distanciaKm && <span className="text-texto-tenue"> · {Number(entrega.distanciaKm).toLocaleString('es-BO')} km</span>}
            </span>
          </li>
        )}
        {entrega.referencia && <li className="flex gap-3"><Signpost className="size-4 shrink-0 text-texto-tenue" /> {entrega.referencia}</li>}
        {entrega.tipoEntrega === 'DOMICILIO_CIUDAD' && <li className="flex gap-3"><Clock className="size-4 shrink-0 text-texto-tenue" /> {HORARIO_ENTREGA[entrega.horarioPreferido] ?? HORARIO_ENTREGA.CUALQUIERA}</li>}
        <li className="flex gap-3"><User className="size-4 shrink-0 text-texto-tenue" /> {entrega.nombreReceptor}</li>
        {entrega.ciReceptor && <li className="flex gap-3"><IdCard className="size-4 shrink-0 text-texto-tenue" /> CI {entrega.ciReceptor} <span className="text-texto-tenue">(recoge con carnet)</span></li>}
        <li className="flex gap-3"><Phone className="size-4 shrink-0 text-texto-tenue" /> <a href={`tel:${entrega.telefonoReceptor}`} className="hover:text-rojo-300">{entrega.telefonoReceptor}</a></li>
        {entrega.fechaEstimada && <li className="flex gap-3"><CalendarDays className="size-4 shrink-0 text-texto-tenue" /> Llega aprox. {new Date(`${entrega.fechaEstimada}T00:00:00`).toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long' })}</li>}
        {entrega.repartidor && <li className="text-texto-suave">Repartidor: <b className="text-white">{entrega.repartidor.nombreCompleto}</b>{entrega.fechaAsignacion && ` · desde ${fechaHora(entrega.fechaAsignacion)}`}</li>}
        {entrega.numeroGuia && <li className="text-texto-suave">{entrega.empresaTransportadora} · guía <b className="text-white">{entrega.numeroGuia}</b></li>}
        {entrega.observacion && <li className="border-l-2 border-white/15 pl-3 text-texto-suave">{entrega.observacion}</li>}
      </ul>
      {conUbicacion && (
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${entrega.latitud},${entrega.longitud}`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 border border-sky-400/30 bg-sky-400/5 py-2.5 text-sm font-semibold text-sky-200 transition-colors hover:bg-sky-400/15"
        >
          <Navigation className="size-4" /> Cómo llegar (Google Maps)
        </a>
      )}
      {(entrega.fotoPaqueteUrl || entrega.evidenciaUrl || entrega.comprobanteEnvioUrl) && (
        <div className="grid grid-cols-3 gap-2">
          <Foto url={entrega.fotoPaqueteUrl} texto="Paquete" />
          <Foto url={entrega.comprobanteEnvioUrl} texto="Guía" />
          <Foto url={entrega.evidenciaUrl} texto="Entregado" />
        </div>
      )}
      {conSeguimiento && <Seguimiento pasos={entrega.seguimiento} />}
    </div>
  )
}
