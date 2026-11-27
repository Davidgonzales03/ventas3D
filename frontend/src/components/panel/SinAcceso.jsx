import { motion } from 'motion/react'
import { ShieldAlert } from 'lucide-react'

import Boton from '@/components/ui/Boton'

/** Se muestra cuando el usuario entra a una sección del panel para la que su rol no tiene permiso. */
export default function SinAcceso() {
  return (
    <div className="grid min-h-[60vh] place-items-center text-center">
      <div>
        <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="mx-auto grid size-20 place-items-center rounded-full border border-rojo-500/40 bg-rojo-500/10 shadow-brillo">
          <ShieldAlert className="size-9 text-rojo-400" />
        </motion.div>
        <h1 className="mt-6 text-2xl uppercase">Sin acceso</h1>
        <p className="mt-2 max-w-sm text-sm text-texto-suave">Tu rol no tiene permiso para esta sección. Si lo necesitas, pídeselo al administrador.</p>
        <Boton to="/panel" variante="contorno" className="mt-6">Volver al inicio del panel</Boton>
      </div>
    </div>
  )
}
