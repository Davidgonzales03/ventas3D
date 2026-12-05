import { describe, expect, it } from 'vitest'

import { MENU_PANEL, menuPermitido, seccionDeRuta } from '@/panel/menu'

/** Igual que tienePermiso del AuthProvider: acepta un permiso o una lista (alcanza con cualquiera). */
function conPermisos(...permisos) {
  const tiene = new Set(permisos)
  return (permiso) => [].concat(permiso).some((p) => tiene.has(p))
}

const rutas = (menu) => menu.flatMap((g) => g.items.map((i) => i.a))

describe('menú del panel según permisos', () => {
  it('sin permisos no muestra nada (ni grupos vacíos)', () => {
    expect(menuPermitido(conPermisos())).toEqual([])
  })

  it('con solo "ver reportes" aparece el dashboard de ventas (permiso alternativo) y Reportes', () => {
    expect(rutas(menuPermitido(conPermisos('reportes.ver_reportes')))).toEqual(['/panel', '/panel/reportes'])
  })

  it('el almacenero ve productos dañados dentro de Inventario', () => {
    const menu = menuPermitido(conPermisos('inventario.view_controlproducto', 'ventas.view_productodaniado'))
    expect(menu.map((g) => g.grupo)).toEqual(['Inventario'])
    expect(rutas(menu)).toEqual(['/panel/stock', '/panel/productos-daniados'])
  })

  it('cada sección tiene permiso, y las rutas no se repiten', () => {
    const items = MENU_PANEL.flatMap((g) => g.items)
    for (const item of items) expect(item.permiso, item.a).toBeTruthy()
    expect(new Set(items.map((i) => i.a)).size).toBe(items.length)
  })
})

describe('sección de una ruta', () => {
  it('elige la coincidencia más larga (detalle de un pedido)', () => {
    expect(seccionDeRuta('/panel/pedidos/15').a).toBe('/panel/pedidos')
  })

  it('el inicio del panel es el dashboard de ventas', () => {
    expect(seccionDeRuta('/panel').a).toBe('/panel')
  })
})
