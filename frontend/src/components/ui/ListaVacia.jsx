import { motion } from 'motion/react'

import Boton from '@/components/ui/Boton'

/** Estado vacío de una lista de la cuenta del cliente, con acceso a la tienda. */
export default function ListaVacia({ icono: Icono, titulo, texto }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="corte-diagonal border border-dashed border-white/10 bg-negro-900 p-12 text-center">
      <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 2, repeat: Infinity }} className="mx-auto w-fit"><Icono className="size-14 text-rojo-500" /></motion.div>
      <p className="mt-4 font-display text-xl font-black uppercase">{titulo}</p>
      <p className="mt-1 text-sm text-texto-suave">{texto}</p>
      <Boton to="/catalogo" className="mt-6">Ir a la tienda</Boton>
    </motion.div>
  )
}
