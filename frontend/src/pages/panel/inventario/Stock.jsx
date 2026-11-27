import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { AlertTriangle, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import emblema from '@/assets/marca/emblema.webp'
import { useAuth } from '@/auth/contexto'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import { Buscador, Selector } from '@/components/panel/Filtros'
import PanelLateral from '@/components/panel/PanelLateral'
import SelectorProducto from '@/components/panel/SelectorProducto'
import Tabla from '@/components/panel/Tabla'
import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import { POR_PAGINA, useFiltrosURL } from '@/panel/useFiltrosURL'
import { mensajeError } from '@/utilidades/errores'
import { fechaHora } from '@/utilidades/estados'

const STOCK = gql`
  query Stock($filtro: FiltroStock, $pagination: OffsetPaginationInput) {
    stock(filtro: $filtro, pagination: $pagination) {
      totalCount
      results { id stockActual stockMinimo stockBajo fechaActualizacion producto { id codigo nombre imagenUrl } almacen { id nombre } }
    }
    almacenes { id nombre }
  }
`
const MINIMO = gql`mutation ActualizarStockMinimo($id: ID!, $stockMinimo: Int!) { actualizarStockMinimo(id: $id, stockMinimo: $stockMinimo) { id stockMinimo stockBajo } }`
const REGISTRAR = gql`
  mutation RegistrarProductoEnAlmacen($productoId: ID!, $almacenId: ID!, $stockMinimo: Int!) {
    registrarProductoEnAlmacen(productoId: $productoId, almacenId: $almacenId, stockMinimo: $stockMinimo) { id }
  }
`

function BarraStock({ actual, minimo, bajo }) {
  const tope = Math.max(actual, minimo * 2, 1)
  return (
    <div className="flex min-w-36 items-center gap-3">
      <span className={`w-8 text-right font-display font-black tabular-nums ${bajo ? 'text-rojo-300' : ''}`}>{actual}</span>
      <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/5">
        <motion.span initial={{ width: 0 }} animate={{ width: `${(actual / tope) * 100}%` }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} className={`absolute inset-y-0 left-0 rounded-full ${bajo ? 'bg-rojo-500' : 'bg-emerald-500'}`} />
        {minimo > 0 && <span title={`Mínimo: ${minimo}`} className="absolute inset-y-0 w-0.5 bg-white/60" style={{ left: `${(minimo / tope) * 100}%` }} />}
      </span>
    </div>
  )
}

function MinimoEditable({ control, puedeEditar }) {
  const [valor, setValor] = useState(String(control.stockMinimo))
  const [guardar, { loading }] = useMutation(MINIMO, { refetchQueries: ['AlertasStock'] })

  async function confirmar() {
    const numero = Number(valor)
    if (numero === control.stockMinimo) return
    if (!Number.isInteger(numero) || numero < 0) {
      setValor(String(control.stockMinimo))
      return
    }
    try {
      await guardar({ variables: { id: control.id, stockMinimo: numero } })
      toast.success(`Mínimo de ${control.producto.nombre}: ${numero}`)
    } catch (error) {
      toast.error(mensajeError(error))
      setValor(String(control.stockMinimo))
    }
  }

  if (!puedeEditar) return <span className="tabular-nums">{control.stockMinimo}</span>
  return (
    <input
      type="number"
      min="0"
      value={valor}
      disabled={loading}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setValor(e.target.value)}
      onBlur={confirmar}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      aria-label={`Stock mínimo de ${control.producto.nombre}`}
      className="h-8 w-20 border border-transparent bg-transparent px-2 text-right tabular-nums outline-none transition-colors hover:border-white/15 focus:border-rojo-500 focus:bg-negro-950"
    />
  )
}

function Registrar({ almacenes, alTerminar }) {
  const [producto, setProducto] = useState(null)
  const [almacenId, setAlmacenId] = useState(almacenes[0]?.id ?? '')
  const [minimo, setMinimo] = useState('2')
  const [registrar, { loading }] = useMutation(REGISTRAR)

  async function guardar(e) {
    e.preventDefault()
    try {
      await registrar({ variables: { productoId: producto.id, almacenId, stockMinimo: Number(minimo) || 0 } })
      toast.success('Producto registrado en el almacén', { description: 'Su stock empieza en 0: súmale con un ingreso o una compra.' })
      alTerminar()
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <SelectorProducto producto={producto} alElegir={setProducto} />
      <select value={almacenId} onChange={(e) => setAlmacenId(e.target.value)} aria-label="Almacén" className="h-12 w-full cursor-pointer border border-white/10 bg-negro-900 px-3 text-sm outline-none focus:border-rojo-500">
        {almacenes.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
      </select>
      <Campo etiqueta="Stock mínimo (alerta)" tipo="number" min="0" value={minimo} onChange={(e) => setMinimo(e.target.value)} ayuda="Avisa en el panel cuando el stock llegue a este número." />
      <Boton type="submit" disabled={!producto || !almacenId} cargando={loading} className="w-full">Registrar</Boton>
    </form>
  )
}

export default function Stock() {
  const { tienePermiso } = useAuth()
  const [filtros, cambiar, pagina] = useFiltrosURL()
  const [registrando, setRegistrando] = useState(false)
  const filtro = {
    ...(filtros.busqueda && { busqueda: filtros.busqueda }),
    ...(filtros.almacenId && { almacenId: filtros.almacenId }),
    soloStockBajo: filtros.alerta === '1',
  }
  const { data, previousData, loading, refetch } = useQuery(STOCK, {
    variables: { filtro, pagination: { offset: (pagina - 1) * POR_PAGINA, limit: POR_PAGINA } },
    fetchPolicy: 'cache-and-network',
  })
  const datos = data ?? previousData
  const puedeEditar = tienePermiso('inventario.change_controlproducto')

  const columnas = [
    {
      titulo: 'Producto',
      principal: true,
      className: 'min-w-60',
      celda: (c) => (
        <span className="flex items-center gap-3">
          <img src={c.producto.imagenUrl || emblema} alt="" className={`size-10 shrink-0 bg-negro-800 ${c.producto.imagenUrl ? 'object-cover' : 'object-contain p-1.5 opacity-30'}`} />
          <span className="min-w-0"><b className="line-clamp-1">{c.producto.nombre}</b><span className="text-xs text-texto-tenue">{c.producto.codigo}</span></span>
        </span>
      ),
    },
    { titulo: 'Almacén', celda: (c) => <span className="text-texto-suave">{c.almacen.nombre}</span> },
    { titulo: 'Stock', celda: (c) => <BarraStock actual={c.stockActual} minimo={c.stockMinimo} bajo={c.stockBajo} /> },
    { titulo: 'Mínimo', className: 'text-right', celda: (c) => <MinimoEditable key={c.stockMinimo} control={c} puedeEditar={puedeEditar} /> },
    { titulo: 'Estado', celda: (c) => (c.stockBajo ? <span className="inline-flex items-center gap-1 text-xs font-bold text-rojo-300"><AlertTriangle className="size-3.5" /> Reponer</span> : <span className="text-xs text-emerald-300">OK</span>) },
    { titulo: 'Último movimiento', celda: (c) => <span className="text-xs text-texto-tenue">{fechaHora(c.fechaActualizacion)}</span> },
  ]

  return (
    <>
      <EncabezadoPanel titulo="Stock" texto="Existencias por almacén. Edita el mínimo para recibir alertas de reposición.">
        {tienePermiso('inventario.add_controlproducto') && <Boton variante="contorno" onClick={() => setRegistrando(true)}><Plus className="size-4" /> Registrar en almacén</Boton>}
      </EncabezadoPanel>
      <div className="mb-5 flex flex-wrap gap-2">
        <Buscador valor={filtros.busqueda} alCambiar={(busqueda) => cambiar({ busqueda })} placeholder="Producto o código…" className="w-full sm:w-72" />
        <Selector etiqueta="Almacén" valor={filtros.almacenId} alCambiar={(almacenId) => cambiar({ almacenId })} opciones={(datos?.almacenes ?? []).map((a) => [a.id, a.nombre])} />
        <button
          onClick={() => cambiar({ alerta: filtros.alerta === '1' ? '' : '1' })}
          aria-pressed={filtros.alerta === '1'}
          className={`flex h-10 cursor-pointer items-center gap-2 border px-3 text-sm transition-colors ${filtros.alerta === '1' ? 'border-rojo-500 bg-rojo-500/15 text-white' : 'border-white/10 text-texto-suave hover:border-white/25'}`}
        >
          <AlertTriangle className="size-4" /> Solo stock bajo
        </button>
      </div>
      <Tabla
        columnas={columnas}
        filas={datos?.stock.results}
        cargando={loading}
        vacio={filtros.alerta === '1' ? 'Ningún producto está por debajo de su mínimo.' : undefined}
        total={datos?.stock.totalCount}
        pagina={pagina}
        alCambiarPagina={(p) => cambiar({ pagina: p })}
      />
      <PanelLateral abierto={registrando} alCerrar={() => setRegistrando(false)} titulo="Registrar en almacén" subtitulo="Para llevar el control de stock de un producto en otro almacén." ancho="max-w-md">
        {registrando && datos && <Registrar almacenes={datos.almacenes} alTerminar={() => { setRegistrando(false); refetch() }} />}
      </PanelLateral>
    </>
  )
}
