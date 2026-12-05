import { gql } from '@apollo/client'
import { useQuery } from '@apollo/client/react'
import { ArrowDownLeft, ArrowUpRight, Banknote, ChevronLeft, ChevronRight, Download, Printer, Scale } from 'lucide-react'
import { useSearchParams } from 'react-router'

import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import Seccion from '@/components/panel/Seccion'
import TarjetaMetrica from '@/components/panel/TarjetaMetrica'
import { descargarCSV } from '@/utilidades/csv'
import { METODO_PAGO } from '@/utilidades/estados'
import { formatoBs } from '@/utilidades/formato'

const CAJA = gql`
  query CajaDiaria($fecha: Date) {
    cajaDiaria(fecha: $fecha) {
      fecha entradas salidas neto efectivoEsperado
      porMetodo { metodo entradas salidas neto cantidad }
      porUsuario { nombre efectivo movimientos }
      movimientos { hora tipo metodo monto documento cliente usuario }
    }
  }
`

const TIPO = {
  COBRO: 'Cobro',
  REEMBOLSO_DANIO: 'Reembolso por daño',
  DEVOLUCION_ANULACION: 'Devolución por anulación',
}

const hoyISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function moverDia(iso, dias) {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + dias)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const hora = (iso) => new Date(iso).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })
const fechaLarga = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

function Monto({ valor }) {
  const n = Number(valor)
  return <span className={`font-semibold tabular-nums ${n < 0 ? 'text-rojo-300' : 'text-emerald-300'}`}>{n < 0 ? '−' : '+'}{formatoBs(Math.abs(n))}</span>
}

export default function Caja() {
  const [params, setParams] = useSearchParams()
  const hoy = hoyISO()
  const fecha = params.get('fecha') || hoy
  const { data, previousData, loading } = useQuery(CAJA, { variables: { fecha }, fetchPolicy: 'cache-and-network', pollInterval: fecha === hoy ? 60000 : 0 })
  const caja = (data ?? previousData)?.cajaDiaria
  const cambiarFecha = (nueva) => setParams(nueva && nueva !== hoy ? { fecha: nueva } : {})

  function exportar() {
    descargarCSV(`caja_${fecha}`, [
      { titulo: 'Hora', csv: (m) => hora(m.hora) },
      { titulo: 'Tipo', csv: (m) => TIPO[m.tipo] },
      { titulo: 'Método', csv: (m) => METODO_PAGO[m.metodo] },
      { titulo: 'Documento', csv: (m) => m.documento },
      { titulo: 'Cliente', csv: (m) => m.cliente },
      { titulo: 'Registró', csv: (m) => m.usuario },
      { titulo: 'Monto (Bs)', csv: (m) => Number(m.monto) },
    ], caja.movimientos)
  }

  return (
    <>
      <EncabezadoPanel titulo="Caja diaria" texto="Todo el dinero que entró y salió en el día. El efectivo esperado es lo que debería contarse en caja al cerrar.">
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button onClick={() => cambiarFecha(moverDia(fecha, -1))} aria-label="Día anterior" className="grid size-10 cursor-pointer place-items-center border border-white/10 hover:border-rojo-500"><ChevronLeft className="size-4" /></button>
          <input type="date" value={fecha} max={hoy} onChange={(e) => cambiarFecha(e.target.value)} className="h-10 border border-white/10 bg-negro-950 px-3 text-sm text-white outline-none [color-scheme:dark] focus:border-rojo-500" />
          <button onClick={() => cambiarFecha(moverDia(fecha, 1))} disabled={fecha >= hoy} aria-label="Día siguiente" className="grid size-10 cursor-pointer place-items-center border border-white/10 hover:border-rojo-500 disabled:cursor-default disabled:opacity-30"><ChevronRight className="size-4" /></button>
          <button onClick={exportar} disabled={!caja?.movimientos.length} className="flex h-10 cursor-pointer items-center gap-1.5 border border-white/10 px-3 text-sm hover:border-rojo-500 disabled:opacity-30"><Download className="size-4" /> CSV</button>
          <button onClick={() => window.print()} className="flex h-10 cursor-pointer items-center gap-1.5 border border-white/10 px-3 text-sm hover:border-rojo-500"><Printer className="size-4" /> Imprimir</button>
        </div>
      </EncabezadoPanel>

      <p className="mb-4 text-sm capitalize text-texto-suave">{fechaLarga(fecha)}</p>

      {!caja ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-32 animate-pulse bg-negro-850" />)}</div>
      ) : (
        <div className={`space-y-6 transition-opacity ${loading && !data ? 'opacity-50' : ''}`}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <TarjetaMetrica indice={0} titulo="Entradas" icono={ArrowDownLeft} valor={caja.entradas} formato={formatoBs} pie="pagos verificados" />
            <TarjetaMetrica indice={1} titulo="Salidas" icono={ArrowUpRight} valor={caja.salidas} formato={formatoBs} pie="reembolsos y devoluciones" />
            <TarjetaMetrica indice={2} titulo="Neto del día" icono={Scale} valor={caja.neto} formato={formatoBs} pie="todos los métodos" />
            <TarjetaMetrica indice={3} titulo="Efectivo en caja" icono={Banknote} valor={caja.efectivoEsperado} formato={formatoBs} pie="cobrado − devuelto en efectivo" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Seccion titulo="Por método de pago">
              {caja.porMetodo.length ? (
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs text-texto-tenue"><th className="pb-2">Método</th><th className="pb-2 text-right">Entró</th><th className="pb-2 text-right">Salió</th><th className="pb-2 text-right">Neto</th></tr></thead>
                  <tbody className="divide-y divide-white/5">
                    {caja.porMetodo.map((m) => (
                      <tr key={m.metodo}>
                        <td className="py-2">{METODO_PAGO[m.metodo]} <span className="text-xs text-texto-tenue">({m.cantidad})</span></td>
                        <td className="py-2 text-right tabular-nums">{formatoBs(m.entradas)}</td>
                        <td className="py-2 text-right tabular-nums">{formatoBs(m.salidas)}</td>
                        <td className="py-2 text-right font-semibold tabular-nums">{formatoBs(m.neto)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="py-6 text-center text-sm text-texto-tenue">Sin movimientos este día.</p>}
            </Seccion>
            <Seccion titulo="Efectivo por persona" retraso={0.05}>
              {caja.porUsuario.length ? (
                <ul className="divide-y divide-white/5 text-sm">
                  {caja.porUsuario.map((p) => (
                    <li key={p.nombre} className="flex items-center justify-between gap-3 py-2">
                      <span>{p.nombre} <span className="text-xs text-texto-tenue">({p.movimientos} mov.)</span></span>
                      <span className="font-semibold tabular-nums">{formatoBs(p.efectivo)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="py-6 text-center text-sm text-texto-tenue">Nadie manejó efectivo este día.</p>}
            </Seccion>
          </div>

          <Seccion titulo={`Movimientos (${caja.movimientos.length})`} retraso={0.1}>
            {caja.movimientos.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead><tr className="text-left text-xs text-texto-tenue"><th className="pb-2">Hora</th><th className="pb-2">Tipo</th><th className="pb-2">Documento</th><th className="pb-2">Cliente</th><th className="pb-2">Método</th><th className="pb-2">Registró</th><th className="pb-2 text-right">Monto</th></tr></thead>
                  <tbody className="divide-y divide-white/5">
                    {caja.movimientos.map((m, i) => (
                      <tr key={`${m.documento}-${m.tipo}-${i}`}>
                        <td className="py-2 tabular-nums text-texto-suave">{hora(m.hora)}</td>
                        <td className="py-2">{TIPO[m.tipo]}</td>
                        <td className="py-2 font-display font-bold">{m.documento}</td>
                        <td className="py-2">{m.cliente}</td>
                        <td className="py-2 text-texto-suave">{METODO_PAGO[m.metodo]}</td>
                        <td className="py-2 text-texto-suave">{m.usuario}</td>
                        <td className="py-2 text-right"><Monto valor={m.monto} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="py-6 text-center text-sm text-texto-tenue">No hubo cobros ni reembolsos este día.</p>}
          </Seccion>
        </div>
      )}
    </>
  )
}
