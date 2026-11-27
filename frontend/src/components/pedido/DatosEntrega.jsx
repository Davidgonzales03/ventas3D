import { Building2, Bus, Clock, IdCard, MapPin, Phone, Signpost, Truck, User } from 'lucide-react'

import { HORARIO_ENTREGA, TIPO_ENTREGA } from '@/utilidades/estados'

/**
 * Datos de entrega de un pedido o una reserva: dónde, quién recibe y, según el tipo,
 * horario y referencia (delivery) o terminal, flota y carnet (envío a otro departamento).
 */
export default function DatosEntrega({ datos, fechaEstimada, children }) {
  const { tipoEntrega, terminal, flota } = datos
  const filas = [
    { icono: Truck, texto: `${TIPO_ENTREGA[tipoEntrega]}${fechaEstimada ? ` · llega aprox. el ${new Date(`${fechaEstimada}T00:00:00`).toLocaleDateString('es-BO', { day: 'numeric', month: 'long' })}` : ''}` },
  ]
  if (tipoEntrega === 'ENVIO_DEPARTAMENTAL' && terminal) {
    filas.push(
      { icono: Building2, texto: `${terminal.nombre} (${terminal.ciudad})`, detalle: terminal.direccion },
      flota && { icono: Bus, texto: `Viaja por ${flota.nombre}`, detalle: flota.telefono ? `Encomiendas: ${flota.telefono}` : '' },
    )
  } else {
    filas.push({ icono: MapPin, texto: datos.direccionEnvio })
  }
  if (tipoEntrega === 'DOMICILIO_CIUDAD') {
    if (datos.referencia) filas.push({ icono: Signpost, texto: datos.referencia })
    filas.push({ icono: Clock, texto: HORARIO_ENTREGA[datos.horarioPreferido] ?? HORARIO_ENTREGA.CUALQUIERA })
  }
  filas.push({ icono: User, texto: datos.nombreReceptor })
  if (datos.telefonoReceptor) filas.push({ icono: Phone, texto: datos.telefonoReceptor })
  if (datos.ciReceptor) filas.push({ icono: IdCard, texto: `CI ${datos.ciReceptor}`, detalle: 'Presenta este carnet al recoger en la terminal' })

  return (
    <ul className="space-y-3 text-sm">
      {filas.filter(Boolean).map(({ icono: Icono, texto, detalle }) => (
        <li key={texto} className="flex gap-3">
          <Icono className="mt-0.5 size-4 shrink-0 text-rojo-400" />
          <span>
            {texto}
            {detalle && <span className="block text-xs text-texto-tenue">{detalle}</span>}
          </span>
        </li>
      ))}
      {children}
    </ul>
  )
}
