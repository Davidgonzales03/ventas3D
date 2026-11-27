import Lenis from 'lenis'
import { useEffect } from 'react'
import { useLocation } from 'react-router'

let lenis = null

/** Scroll suave (Lenis) y vuelta arriba al cambiar de página. Respeta "reducir movimiento". */
export function useScrollSuave() {
  const { pathname } = useLocation()

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    lenis = new Lenis({ autoRaf: true, lerp: 0.1 })
    return () => {
      lenis.destroy()
      lenis = null
    }
  }, [])

  useEffect(() => {
    if (lenis) lenis.scrollTo(0, { immediate: true })
    else window.scrollTo(0, 0)
  }, [pathname])
}

/** Sube al inicio de la página con animación (compatible con Lenis). */
export function irArriba() {
  if (lenis) lenis.scrollTo(0, { duration: 1 })
  else window.scrollTo({ top: 0, behavior: 'smooth' })
}

export function detenerScroll(detener) {
  if (!lenis) {
    document.body.style.overflow = detener ? 'hidden' : ''
    return
  }
  if (detener) lenis.stop()
  else lenis.start()
}
