import CampoArchivo from '@/components/panel/CampoArchivo'
import Interruptor from '@/components/panel/Interruptor'
import Campo from '@/components/ui/Campo'

const CAJA = 'w-full border bg-negro-900/80 px-4 text-sm text-white outline-none transition-colors focus:border-rojo-500'

/**
 * Campos de formulario a partir de una definición:
 * { nombre, etiqueta, tipo: 'texto'|'numero'|'area'|'select'|'interruptor'|'archivo'|'fecha'|'color', opciones, ayuda, ancho: 'completo' }
 * `valores` y `errores` son objetos por nombre de campo; `alCambiar(nombre, valor)`.
 */
export default function FormularioCampos({ campos, valores, errores = {}, alCambiar, archivosActuales = {} }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {campos.map((c) => {
        const valor = valores[c.nombre]
        const error = errores[c.nombre]
        const ancho = c.ancho === 'completo' || ['area', 'archivo'].includes(c.tipo) ? 'sm:col-span-2' : ''
        const etiqueta = c.requerido ? `${c.etiqueta} *` : c.etiqueta

        if (c.tipo === 'interruptor') {
          return (
            <div key={c.nombre} className={`flex items-center justify-between gap-4 border border-white/10 bg-negro-900/80 px-4 py-3 ${ancho}`}>
              <span>
                <span className="block text-sm">{c.etiqueta}</span>
                {c.ayuda && <span className="block text-xs text-texto-tenue">{c.ayuda}</span>}
              </span>
              <Interruptor activo={Boolean(valor)} alCambiar={(v) => alCambiar(c.nombre, v)} etiqueta={c.etiqueta} />
            </div>
          )
        }
        if (c.tipo === 'multiple') {
          // Varias opciones a la vez (valor = lista de claves), como fichas que se encienden
          const elegidos = valor ?? []
          const alternar = (v) => alCambiar(c.nombre, elegidos.includes(v) ? elegidos.filter((x) => x !== v) : [...elegidos, v])
          return (
            <fieldset key={c.nombre} className="sm:col-span-2">
              <legend className="mb-2 block text-xs uppercase tracking-widest text-texto-tenue">{etiqueta} · {elegidos.length} elegida(s)</legend>
              <div className="flex flex-wrap gap-2">
                {c.opciones.map(([v, t]) => {
                  const activo = elegidos.includes(v)
                  return (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={activo}
                      onClick={() => alternar(v)}
                      className={`cursor-pointer border px-3 py-2 text-xs transition-colors ${activo ? 'border-rojo-500 bg-rojo-500/15 text-white' : 'border-white/10 bg-negro-900/80 text-texto-suave hover:border-white/30'}`}
                    >
                      {activo ? '✓ ' : ''}{t}
                    </button>
                  )
                })}
              </div>
              {(error || c.ayuda) && <span className={`mt-1 block text-xs ${error ? 'text-rojo-300' : 'text-texto-tenue'}`}>{error || c.ayuda}</span>}
            </fieldset>
          )
        }
        if (c.tipo === 'archivo') {
          return (
            <div key={c.nombre} className={ancho}>
              <CampoArchivo etiqueta={etiqueta} aceptar={c.aceptar} maxMb={c.maxMb} archivo={valor} alElegir={(f) => alCambiar(c.nombre, f)} actualUrl={archivosActuales[c.nombre]} ayuda={c.ayuda} />
            </div>
          )
        }
        if (['area', 'select', 'fecha', 'color'].includes(c.tipo)) {
          return (
            <label key={c.nombre} className={`block ${ancho}`}>
              <span className="mb-1 block text-xs uppercase tracking-widest text-texto-tenue">{etiqueta}</span>
              {c.tipo === 'area' && <textarea value={valor ?? ''} onChange={(e) => alCambiar(c.nombre, e.target.value)} rows={c.filas ?? 4} className={`${CAJA} py-3 ${error ? 'border-rojo-500/70' : 'border-white/10'}`} />}
              {c.tipo === 'select' && (
                <select value={valor ?? ''} onChange={(e) => alCambiar(c.nombre, e.target.value)} className={`${CAJA} h-12 cursor-pointer ${error ? 'border-rojo-500/70' : 'border-white/10'}`}>
                  <option value="">Elegir…</option>
                  {c.opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              )}
              {c.tipo === 'fecha' && <input type="date" value={valor ?? ''} onChange={(e) => alCambiar(c.nombre, e.target.value)} className={`${CAJA} h-12 [color-scheme:dark] ${error ? 'border-rojo-500/70' : 'border-white/10'}`} />}
              {c.tipo === 'color' && (
                <span className="flex items-center gap-3">
                  <input type="color" value={valor || '#111114'} onChange={(e) => alCambiar(c.nombre, e.target.value)} className="h-12 w-16 cursor-pointer border border-white/10 bg-transparent" />
                  <span className="font-mono text-sm text-texto-suave">{valor}</span>
                </span>
              )}
              {(error || c.ayuda) && <span className={`mt-1 block text-xs ${error ? 'text-rojo-300' : 'text-texto-tenue'}`}>{error || c.ayuda}</span>}
            </label>
          )
        }
        return (
          <Campo
            key={c.nombre}
            className={ancho}
            etiqueta={etiqueta}
            tipo={c.tipo === 'numero' ? 'number' : 'text'}
            step={c.paso}
            min={c.min}
            inputMode={c.tipo === 'numero' ? 'decimal' : undefined}
            value={valor ?? ''}
            onChange={(e) => alCambiar(c.nombre, e.target.value)}
            error={error}
            ayuda={c.ayuda}
          />
        )
      })}
    </div>
  )
}
