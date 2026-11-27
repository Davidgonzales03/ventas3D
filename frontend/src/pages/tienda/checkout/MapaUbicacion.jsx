// Mapa para marcar el punto de entrega (Leaflet + OpenStreetMap). Se carga de forma diferida.
import 'leaflet/dist/leaflet.css'

import L from 'leaflet'
import { motion } from 'motion/react'
import { Crosshair } from 'lucide-react'
import { useState } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { toast } from 'sonner'

// Íconos propios (HTML) en lugar de las imágenes por defecto de Leaflet, que no se empaquetan bien con Vite
const ICONO_TIENDA = L.divIcon({
  className: '',
  html: '<div class="mapa-tienda">EMSERTEC</div>',
  iconSize: [92, 28],
  iconAnchor: [46, 14],
})
const ICONO_CLIENTE = L.divIcon({
  className: '',
  html: '<div class="mapa-pin"><span></span></div>',
  iconSize: [36, 46],
  iconAnchor: [18, 44],
})

function Clics({ alElegir }) {
  useMapEvents({ click: (e) => alElegir([e.latlng.lat, e.latlng.lng]) })
  return null
}

function BotonMiUbicacion({ alElegir }) {
  const mapa = useMap()
  const [buscando, setBuscando] = useState(false)
  function ubicar() {
    if (!navigator.geolocation) return toast.error('Tu navegador no permite obtener la ubicación.')
    setBuscando(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const punto = [coords.latitude, coords.longitude]
        alElegir(punto)
        mapa.flyTo(punto, 16, { duration: 1.2 })
        setBuscando(false)
      },
      () => {
        toast.error('No pudimos obtener tu ubicación. Márcala tocando el mapa.')
        setBuscando(false)
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.9 }}
      onClick={ubicar}
      className="absolute right-3 bottom-3 z-[500] flex cursor-pointer items-center gap-2 bg-rojo-500 px-3 py-2 font-display text-xs font-bold uppercase text-white shadow-brillo"
    >
      <Crosshair className={`size-4 ${buscando ? 'animate-spin' : ''}`} /> Usar mi ubicación
    </motion.button>
  )
}

/** `tienda` = [lat, lng] · `punto` = [lat, lng] | null · `alElegir(punto)` */
export default function MapaUbicacion({ tienda, punto, alElegir }) {
  return (
    // data-lenis-prevent: la rueda del mouse hace zoom en el mapa en lugar de desplazar la página
    <div data-lenis-prevent className="mapa-oscuro relative h-72 overflow-hidden border border-white/10 sm:h-80">
      <MapContainer center={punto ?? tienda} zoom={14} scrollWheelZoom className="size-full" attributionControl>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Marker position={tienda} icon={ICONO_TIENDA} interactive={false} />
        {punto && (
          <>
            <Polyline positions={[tienda, punto]} pathOptions={{ color: '#e3141c', weight: 3, dashArray: '8 8', className: 'mapa-ruta' }} />
            <Marker
              position={punto}
              icon={ICONO_CLIENTE}
              draggable
              eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); alElegir([p.lat, p.lng]) } }}
            />
          </>
        )}
        <Clics alElegir={alElegir} />
        <BotonMiUbicacion alElegir={alElegir} />
      </MapContainer>
      {!punto && (
        <motion.p
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="pointer-events-none absolute top-3 left-1/2 z-[500] -translate-x-1/2 bg-negro-950/85 px-4 py-2 text-xs whitespace-nowrap text-white backdrop-blur"
        >
          Toca el mapa para marcar dónde entregamos
        </motion.p>
      )}
    </div>
  )
}
