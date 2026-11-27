// Carrito en el navegador (no requiere sesión). Precios y stock se revalidan en el servidor antes de comprar.
import { useSyncExternalStore } from 'react'

const CLAVE = 'emsertec.carrito'
const oyentes = new Set()

function leer() {
  try {
    const items = JSON.parse(localStorage.getItem(CLAVE))
    return Array.isArray(items) ? items : []
  } catch {
    return []
  }
}

let items = leer()

function guardar(nuevos) {
  items = nuevos
  try {
    localStorage.setItem(CLAVE, JSON.stringify(items))
  } catch {
    /* sin almacenamiento: el carrito vive en memoria */
  }
  oyentes.forEach((oyente) => oyente())
}

function suscribir(oyente) {
  oyentes.add(oyente)
  return () => oyentes.delete(oyente)
}

/** producto: { id, slug, nombre, precioVenta, imagenUrl } */
export function agregarAlCarrito(producto, cantidad = 1) {
  const existente = items.find((item) => item.productoId === producto.id)
  if (existente) {
    guardar(items.map((item) => (item === existente ? { ...item, cantidad: item.cantidad + cantidad } : item)))
  } else {
    guardar([
      ...items,
      {
        productoId: producto.id,
        slug: producto.slug,
        nombre: producto.nombre,
        precio: producto.precioVenta,
        imagenUrl: producto.imagenUrl,
        cantidad,
      },
    ])
  }
}

export function cambiarCantidad(productoId, cantidad) {
  guardar(
    cantidad <= 0
      ? items.filter((item) => item.productoId !== productoId)
      : items.map((item) => (item.productoId === productoId ? { ...item, cantidad } : item)),
  )
}

export function quitarDelCarrito(productoId) {
  guardar(items.filter((item) => item.productoId !== productoId))
}

export function vaciarCarrito() {
  guardar([])
}

export function useCarrito() {
  const actuales = useSyncExternalStore(suscribir, () => items)
  return {
    items: actuales,
    cantidadTotal: actuales.reduce((total, item) => total + item.cantidad, 0),
  }
}
