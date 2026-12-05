import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { COLOR_GRILLA, compacto, etiquetaPeriodo, TEXTO_EJE } from '@/panel/graficos'
import { formatoBs } from '@/utilidades/formato'

const ROJO = '#e3141c'

function Globo({ active, payload, agrupacion, campo, formato, detalle }) {
  if (!active || !payload?.length) return null
  const punto = payload[0].payload
  return (
    <div className="border border-white/10 bg-negro-900/95 px-3 py-2 shadow-xl backdrop-blur">
      <p className="font-display text-base font-black">{formato(punto[campo])}</p>
      <p className="text-xs text-texto-suave">{detalle(punto)} · {etiquetaPeriodo(punto.periodo, agrupacion)}</p>
    </div>
  )
}

const ventas = (punto) => `${punto.cantidad} ventas`

/**
 * Serie por día, semana o mes (por defecto, ventas en Bs). Una sola serie: el título de la tarjeta la nombra, sin leyenda.
 * `campo`: 'total' o 'cantidad' (lo que mide la curva); `formato` y `detalle` arman el globo al pasar el cursor.
 */
export default function GraficoVentas({ serie, agrupacion, campo = 'total', formato = formatoBs, detalle = ventas }) {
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
          <CartesianGrid vertical={false} stroke={COLOR_GRILLA} />
          <XAxis dataKey="periodo" tickFormatter={(p) => etiquetaPeriodo(p, agrupacion)} tick={TEXTO_EJE} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis tickFormatter={compacto} allowDecimals={campo !== 'cantidad'} tick={TEXTO_EJE} axisLine={false} tickLine={false} width={44} />
          <Tooltip content={<Globo agrupacion={agrupacion} campo={campo} formato={formato} detalle={detalle} />} cursor={{ stroke: 'rgba(255,255,255,0.35)', strokeWidth: 1 }} />
          <Area
            type="monotone"
            dataKey={campo}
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
