import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { COLOR_GRILLA, compacto, etiquetaPeriodo, TEXTO_EJE } from '@/panel/graficos'
import { formatoBs } from '@/utilidades/formato'

// Paleta validada (contraste y daltonismo) sobre el fondo del panel #111114
const SERIES = [
  { clave: 'ventas', texto: 'Ventas', color: '#e3141c' },
  { clave: 'compras', texto: 'Compras', color: '#3b82f6' },
]

function Globo({ active, payload, agrupacion }) {
  if (!active || !payload?.length) return null
  const punto = payload[0].payload
  return (
    <div className="border border-white/10 bg-negro-900/95 px-3 py-2 shadow-xl backdrop-blur">
      <p className="mb-1 text-xs text-texto-suave">{etiquetaPeriodo(punto.periodo, agrupacion)}</p>
      {SERIES.map((s) => (
        <p key={s.clave} className="flex items-center gap-2 text-sm">
          <span aria-hidden className="size-2.5 rounded-sm" style={{ background: s.color }} />
          <span className="text-texto-suave">{s.texto}</span>
          <span className="ml-auto pl-4 font-semibold tabular-nums">{formatoBs(punto[s.clave])}</span>
        </p>
      ))}
    </div>
  )
}

/** Compras y ventas (Bs) por período, en barras lado a lado sobre un mismo eje. */
export default function GraficoComprasVentas({ serie, agrupacion }) {
  const datos = serie.map((p) => ({ ...p, compras: Number(p.compras), ventas: Number(p.ventas) }))
  return (
    <div>
      <ul className="mb-3 flex gap-4 text-xs text-texto-suave">
        {SERIES.map((s) => (
          <li key={s.clave} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ background: s.color }} />{s.texto}
          </li>
        ))}
      </ul>
      <div className="h-72 w-full">
        <ResponsiveContainer>
          <BarChart data={datos} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barGap={2} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke={COLOR_GRILLA} />
            <XAxis dataKey="periodo" tickFormatter={(p) => etiquetaPeriodo(p, agrupacion)} tick={TEXTO_EJE} axisLine={false} tickLine={false} minTickGap={24} />
            <YAxis tickFormatter={compacto} tick={TEXTO_EJE} axisLine={false} tickLine={false} width={44} />
            <Tooltip content={<Globo agrupacion={agrupacion} />} cursor={{ fill: 'rgba(255,255,255,0.05)' }} />
            {SERIES.map((s) => (
              <Bar key={s.clave} dataKey={s.clave} name={s.texto} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={28} animationDuration={900} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
