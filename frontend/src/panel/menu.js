import {
  BadgeDollarSign, BarChart3, Boxes, Building2, Bus, CalendarClock, ClipboardList, FolderTree, LayoutDashboard,
  PackageMinus, PackagePlus, Route, Ruler, ShieldCheck, ShoppingBag, Tags, Truck, UserRound, Users, Warehouse, Wallet,
} from 'lucide-react'

// Secciones del panel. Cada una aparece solo si el usuario tiene su permiso (el Administrador ve todo).
// `contador` enlaza la sección con un número en vivo del PanelLayout (pagos en revisión, alertas de stock).
export const MENU_PANEL = [
  {
    grupo: 'General',
    items: [
      { a: '/panel', texto: 'Dashboard', icono: LayoutDashboard, permiso: 'reportes.ver_reportes', exacto: true },
      { a: '/panel/reportes', texto: 'Reportes', icono: BarChart3, permiso: 'reportes.ver_reportes' },
    ],
  },
  {
    grupo: 'Operación',
    items: [
      { a: '/panel/pagos', texto: 'Pagos', icono: Wallet, permiso: 'pagos.view_pago', contador: 'pagos' },
      { a: '/panel/pedidos', texto: 'Pedidos', icono: ShoppingBag, permiso: 'ventas.view_notaventa' },
      { a: '/panel/preventas', texto: 'Preventas', icono: CalendarClock, permiso: 'ventas.view_preventa' },
      { a: '/panel/entregas', texto: 'Entregas', icono: Truck, permiso: 'entregas.view_entrega' },
    ],
  },
  {
    grupo: 'Catálogo',
    items: [
      { a: '/panel/productos', texto: 'Productos', icono: Boxes, permiso: 'catalogo.view_producto' },
      { a: '/panel/categorias', texto: 'Categorías', icono: FolderTree, permiso: 'catalogo.change_categoria' },
      { a: '/panel/marcas', texto: 'Marcas', icono: Tags, permiso: 'catalogo.change_marca' },
      { a: '/panel/unidades', texto: 'Unidades de medida', icono: Ruler, permiso: 'catalogo.view_unidadmedida' },
    ],
  },
  {
    grupo: 'Inventario',
    items: [
      { a: '/panel/stock', texto: 'Stock', icono: ClipboardList, permiso: 'inventario.view_controlproducto', contador: 'stock' },
      { a: '/panel/ingresos', texto: 'Ingresos', icono: PackagePlus, permiso: 'inventario.view_ingreso' },
      { a: '/panel/egresos', texto: 'Egresos', icono: PackageMinus, permiso: 'inventario.view_egreso' },
      { a: '/panel/almacenes', texto: 'Almacenes', icono: Warehouse, permiso: 'inventario.view_almacen' },
    ],
  },
  {
    grupo: 'Compras',
    items: [
      { a: '/panel/compras', texto: 'Compras', icono: BadgeDollarSign, permiso: 'compras.view_notacompra' },
      { a: '/panel/proveedores', texto: 'Proveedores', icono: Building2, permiso: 'compras.view_proveedor' },
    ],
  },
  {
    grupo: 'Administración',
    items: [
      { a: '/panel/usuarios', texto: 'Usuarios', icono: Users, permiso: 'usuarios.view_usuario' },
      { a: '/panel/clientes', texto: 'Clientes', icono: UserRound, permiso: 'usuarios.view_cliente' },
      { a: '/panel/roles', texto: 'Roles y permisos', icono: ShieldCheck, permiso: 'auth.view_group' },
      { a: '/panel/tarifas', texto: 'Tarifas de envío', icono: Route, permiso: 'ventas.change_tarifadepartamento' },
      { a: '/panel/terminales', texto: 'Terminales y flotas', icono: Bus, permiso: 'ventas.view_terminalbuses' },
    ],
  },
]

/** Menú recortado a lo que el usuario puede ver (sin grupos vacíos). */
export function menuPermitido(tienePermiso) {
  return MENU_PANEL
    .map((grupo) => ({ ...grupo, items: grupo.items.filter((item) => tienePermiso(item.permiso)) }))
    .filter((grupo) => grupo.items.length)
}

/** Sección del menú que corresponde a una ruta (la coincidencia más larga). */
export function seccionDeRuta(pathname) {
  return MENU_PANEL.flatMap((g) => g.items)
    .filter((item) => pathname === item.a || (!item.exacto && pathname.startsWith(`${item.a}/`)))
    .sort((a, b) => b.a.length - a.a.length)[0]
}
