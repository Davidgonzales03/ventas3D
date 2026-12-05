// Texto y color de cada estado que devuelve el backend (los enums GraphQL llegan por NOMBRE, en mayúsculas).

const COLOR = {
  ambar: 'border-amber-400/40 bg-amber-400/10 text-amber-300',
  azul: 'border-sky-400/40 bg-sky-400/10 text-sky-300',
  violeta: 'border-violet-400/40 bg-violet-400/10 text-violet-300',
  verde: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300',
  rojo: 'border-rojo-500/50 bg-rojo-500/10 text-rojo-300',
  gris: 'border-white/15 bg-white/5 text-texto-suave',
}

export const ESTADO_VENTA = {
  PENDIENTE: { texto: 'Pendiente de pago', color: COLOR.ambar },
  CONFIRMADA: { texto: 'Confirmado', color: COLOR.azul },
  EN_PREPARACION: { texto: 'En preparación', color: COLOR.violeta },
  ENVIADA: { texto: 'En camino', color: COLOR.azul },
  ENTREGADA: { texto: 'Entregado', color: COLOR.verde },
  CANCELADA: { texto: 'Cancelado', color: COLOR.gris },
}

export const ESTADO_PREVENTA = {
  PENDIENTE_PAGO: { texto: 'Pendiente de pago', color: COLOR.ambar },
  CONFIRMADA: { texto: 'Reservada', color: COLOR.verde },
  CONVERTIDA: { texto: 'Producto disponible', color: COLOR.azul },
  CANCELADA: { texto: 'Cancelada', color: COLOR.gris },
  REEMBOLSADA: { texto: 'Reembolsada', color: COLOR.gris },
}

export const ESTADO_PAGO = {
  PENDIENTE: { texto: 'En revisión', color: COLOR.ambar },
  VERIFICADO: { texto: 'Verificado', color: COLOR.verde },
  RECHAZADO: { texto: 'Rechazado', color: COLOR.rojo },
  REEMBOLSADO: { texto: 'Reembolsado', color: COLOR.gris },
}

export const ESTADO_DEVOLUCION = {
  SOLICITADA: { texto: 'En revisión', color: COLOR.ambar },
  REEMBOLSADA: { texto: 'Reembolsada', color: COLOR.verde },
  RECHAZADA: { texto: 'Rechazada', color: COLOR.gris },
  VENCIDA: { texto: 'Vencida', color: COLOR.gris },
}

export const ESTADO_PRODUCTO_DANIADO = {
  PENDIENTE: { texto: 'Por decidir', color: COLOR.ambar },
  EN_GARANTIA: { texto: 'En garantía', color: COLOR.azul },
  REPARADO: { texto: 'Reparado', color: COLOR.verde },
  DESECHADO: { texto: 'Desechado', color: COLOR.gris },
}

// Cómo recibe el cliente el reembolso: en la ciudad, efectivo en tienda; desde otro departamento, por QR
export const METODO_REEMBOLSO = { EFECTIVO: 'Efectivo en tienda', QR: 'Pago por QR' }

export const METODO_PAGO = { QR: 'Pago con QR', EFECTIVO: 'Efectivo' }

export const TIPO_ENTREGA = {
  RETIRO_TIENDA: 'Retiro en tienda',
  DOMICILIO_CIUDAD: 'Delivery en Santa Cruz',
  ENVIO_DEPARTAMENTAL: 'Envío a terminal de buses',
}

export const HORARIO_ENTREGA = {
  CUALQUIERA: 'Cualquier hora',
  MANANA: 'Mañana (9:00 a 12:30)',
  TARDE: 'Tarde (14:30 a 19:00)',
}

export function fechaCorta(iso) {
  return new Date(iso).toLocaleDateString('es-BO', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function fechaHora(iso) {
  return new Date(iso).toLocaleString('es-BO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export const ESTADO_PAGO_VENTA = {
  PENDIENTE: { texto: 'Por cobrar', color: COLOR.ambar },
  PAGADO: { texto: 'Pagado', color: COLOR.verde },
  REEMBOLSADO: { texto: 'Reembolsado', color: COLOR.gris },
}

export const ESTADO_ENTREGA = {
  PENDIENTE: { texto: 'Pendiente', color: COLOR.ambar },
  EN_PREPARACION: { texto: 'En preparación', color: COLOR.violeta },
  LISTO_PARA_RETIRO: { texto: 'Listo para retiro', color: COLOR.azul },
  DESPACHADO: { texto: 'En camino', color: COLOR.azul },
  ENTREGADO: { texto: 'Entregado', color: COLOR.verde },
  CANCELADO: { texto: 'Cancelado', color: COLOR.gris },
}

export const ESTADO_ACTIVO = {
  true: { texto: 'Activo', color: COLOR.verde },
  false: { texto: 'Inactivo', color: COLOR.gris },
}

/** Fecha local en formato AAAA-MM-DD (lo que esperan los filtros Date del backend y los <input type="date">). */
export function fechaISO(fecha = new Date()) {
  const d = new Date(fecha)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
