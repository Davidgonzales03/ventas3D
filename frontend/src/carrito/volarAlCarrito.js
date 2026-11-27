/** Animación de "volar al carrito": una copia de la imagen viaja desde `origen` hasta el ícono del carrito. */
export function volarAlCarrito(origen, imagenUrl) {
  const destino = document.getElementById('icono-carrito')
  if (!origen || !destino || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const desde = origen.getBoundingClientRect()
  const hasta = destino.getBoundingClientRect()
  const tamano = Math.min(desde.width, desde.height, 140)

  const copia = document.createElement('img')
  copia.src = imagenUrl
  copia.alt = ''
  Object.assign(copia.style, {
    position: 'fixed',
    zIndex: 100,
    left: `${desde.left + desde.width / 2 - tamano / 2}px`,
    top: `${desde.top + desde.height / 2 - tamano / 2}px`,
    width: `${tamano}px`,
    height: `${tamano}px`,
    objectFit: 'cover',
    borderRadius: '12px',
    boxShadow: '0 0 40px rgb(227 20 28 / 0.7)',
    pointerEvents: 'none',
  })
  document.body.appendChild(copia)

  const dx = hasta.left + hasta.width / 2 - (desde.left + desde.width / 2)
  const dy = hasta.top + hasta.height / 2 - (desde.top + desde.height / 2)
  copia
    .animate(
      [
        { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
        { transform: `translate(${dx * 0.4}px, ${dy - 120}px) scale(0.7) rotate(-12deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.1) rotate(20deg)`, opacity: 0.3 },
      ],
      { duration: 850, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' },
    )
    .finished.finally(() => {
      copia.remove()
      destino.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35) rotate(-10deg)' }, { transform: 'scale(1)' }], { duration: 400 })
    })
}
