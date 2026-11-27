import { useState } from 'react'
import { useOutlet } from 'react-router'

/** Mantiene el contenido de la página que sale mientras dura su animación de salida (con AnimatePresence). */
export default function PaginaCongelada() {
  const outlet = useOutlet()
  const [congelado] = useState(outlet)
  return congelado
}
