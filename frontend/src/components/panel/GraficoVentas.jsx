import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { formatoBs } from '@/utilidades/formato'

const ROJO = '#e3141c'
const MESES = { MES: { month: 'short', year: '2-digit' }, SEMANA: { day: 'numeric', month: 'short' }, DIA: { day: 'numeric', month: 'short' } }

function etiquetaPeriodo(periodo, agrupacion) {
  const texto = new Date(`${periodo}T00:00:00`).toLocaleDateString('es-BO', MESES[agrupacion])
  return agrupacion === 'SEMANA' ? `Sem. ${texto}` : texto
}

function compacto(valor) {
  return valor >= 1000 ? `${(valor / 1000).toLocaleString('es-BO', { maximumFractionDigits: 1 })}k` : String(valor)
}

function Globo({ active, payload, agrupacion }) {
  if (!active || !payload?.length) return null
  const punto = payload[0].payload
  return (
    <div className="border border-white/10 bg-negro-900/95 px-3 py-2 shadow-xl backdrop-blur">
      <p className="font-display text-base font-black">{formatoBs(punto.total)}</p>
      <p className="text-xs text-texto-suave">{punto.cantidad} ventas · {etiquetaPeriodo(punto.periodo, agrupacion)}</p>
    </div>
  )
}

/** Ventas (Bs) por día, semana o mes. Una sola serie: el título de la tarjeta la nombra, sin leyenda. */
export default function GraficoVentas({ serie, agrupacion }) {
  const datos = serie.map((p) => ({ ...p, total: Number(p.total) }))
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <AreaChart data={datos} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="relleno-ventas" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ROJO} stopOpacity={0.45} />
              <stop offset="100%" stopColor={ROJO} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
          <XAxis dataKey="periodo" tickFormatter={(p) => etiquetaPeriodo(p, agrupacion)} tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis tickFormatter={compacto} tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
          <Tooltip content={<Globo agrupacion={agrupacion} />} cursor={{ stroke: 'rgba(255,255,255,0.35)', strokeWidth: 1 }} />
          <Area
            type="monotone"
            dataKey="total"
            stroke={ROJO}
            strokeWidth={2}
            fill="url(#relleno-ventas)"
            activeDot={{ r: 5, fill: ROJO, stroke: '#111114', strokeWidth: 2 }}
            animationDuration={1200}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
