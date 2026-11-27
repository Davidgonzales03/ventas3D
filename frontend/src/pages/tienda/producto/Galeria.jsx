import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'

import emblema from '@/assets/marca/emblema.webp'

/** Galería con fundido entre imágenes y lupa que sigue al cursor. */
export default function Galeria({ imagenes, nombre }) {
  const [actual, setActual] = useState(0)
  const [lupa, setLupa] = useState(null)
  const lista = imagenes.length ? imagenes : [{ url: emblema, sinFoto: true }]
  const imagen = lista[Math.min(actual, lista.length - 1)]

  return (
    <div>
      <div
        className="relative aspect-square cursor-zoom-in overflow-hidden bg-gradient-to-b from-negro-800 to-negro-900"
        onPointerMove={(e) => {
          const caja = e.currentTarget.getBoundingClientRect()
          setLupa(`${((e.clientX - caja.left) / caja.width) * 100}% ${((e.clientY - caja.top) / caja.height) * 100}%`)
        }}
        onPointerLeave={() => setLupa(null)}
      >
        <AnimatePresence mode="wait">
          <motion.img
            key={imagen.url}
            src={imagen.url}
            alt={imagen.textoAlternativo || nombre}
            initial={{ opacity: 0, scale: 1.08 }}
            animate={{ opacity: 1, scale: lupa && !imagen.sinFoto ? 1.8 : 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: lupa ? 0.25 : 0.5, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: lupa ?? 'center' }}
            className={`size-full ${imagen.sinFoto ? 'object-contain p-20 opacity-20 grayscale' : 'object-contain'}`}
          />
        </AnimatePresence>
      </div>
      {lista.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {lista.map((img, i) => (
            <motion.button
              key={img.url}
              onClick={() => setActual(i)}
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.9 }}
              aria-label={`Ver imagen ${i + 1}`}
              className={`relative size-16 shrink-0 cursor-pointer overflow-hidden border-2 transition-colors sm:size-20 ${i === actual ? 'border-rojo-500' : 'border-transparent opacity-60 hover:opacity-100'}`}
            >
              <img src={img.url} alt="" className="size-full object-cover" />
            </motion.button>
          ))}
        </div>
      )}
    </div>
  )
}
