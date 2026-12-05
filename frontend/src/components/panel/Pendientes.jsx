import { motion } from 'motion/react'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'

import { useAuth } from '@/auth/contexto'

import NumeroAnimado from './NumeroAnimado'

function Pendiente({ item, valor, indice }) {
  const { tienePermiso } = useAuth()
  const Icono = item.icono
  const urgente = valor > 0
  const enlace = item.a && tienePermiso(item.permiso)
  const contenido = (
    <>
      <span className={`grid size-10 shrink-0 place-items-center ${urgente ? 'bg-rojo-500 text-white shadow-brillo' : 'bg-white/5 text-texto-tenue'}`}>
        <Icono className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block font-display text-2xl font-black leading-none ${urgente ? '' : 'text-texto-tenue'}`}><NumeroAnimado valor={valor} /></span>
        <span className="mt-1 block truncate text-xs text-texto-suave">{item.texto}</span>
      </span>
      {enlace && <ArrowUpRight className="size-4 shrink-0 text-texto-tenue transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-rojo-400" />}
    </>
  )
  const clases = `group flex items-center gap-3 border p-3 transition-colors ${urgente ? 'border-rojo-500/30 bg-rojo-500/5 hover:border-rojo-500/70' : 'border-white/5 bg-negro-850 hover:border-white/15'}`
  return (
    <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2 + indice * 0.05 }}>
      {enlace ? <Link to={item.a} className={clases}>{contenido}</Link> : <div className={clases}>{contenido}</div>}
    </motion.div>
  )
}

/**
 * "Necesita atención": un aviso por tarea pendiente, en rojo si hay algo por hacer.
 * `items`: [{ clave, texto, icono, a?, permiso? }] (el aviso enlaza a `a` si el usuario tiene `permiso`);
 * `datos`: objeto con el número de cada `clave`.
 */
export default function Pendientes({ items, datos, titulo = 'Necesita atención' }) {
  return (
    <div>
      <h2 className="mb-3 font-display text-xs font-bold uppercase tracking-[0.2em] text-texto-suave">{titulo}</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item, i) => <Pendiente key={item.clave} item={item} valor={datos[item.clave]} indice={i} />)}
      </div>
    </div>
  )
}
