import {
  BadgeDollarSign, Banknote, BarChart3, Boxes, Building2, Bus, CalendarClock, ClipboardList, FolderTree, LayoutDashboard,
  PackageMinus, PackagePlus, PackageSearch, PackageX, QrCode, Wrench, ReceiptText, Route, Ruler, ShieldCheck, ShoppingBag, Tags, Timer, Truck, UserRound,
  Users, UsersRound, Warehouse, Wallet,
} from 'lucide-react'

// Secciones del panel. Cada una aparece solo si el usuario tiene su permiso (el Administrador ve todo).
// `permiso` puede ser una lista: la sección aparece con cualquiera de ellos.
// `contador` enlaza la sección con un número en vivo del PanelLayout (pagos en revisión, alertas de stock).
// `titulo` (opcional) reemplaza a `texto` en la barra superior y la pestaña, cuando el texto corto del menú se repite.
export const MENU_PANEL = [
  {
    grupo: 'Dashboards',
    items: [
      { a: '/panel', texto: 'Ventas', titulo: 'Dashboard de ventas', icono: LayoutDashboard, permiso: ['reportes.ver_dashboard_ventas', 'reportes.ver_reportes'], exacto: true },
      { a: '/panel/dashboard/inventario', texto: 'Inventario', titulo: 'Dashboard de inventario', icono: PackageSearch, permiso: 'reportes.ver_dashboard_inventario' },
      { a: '/panel/dashboard/entregas', texto: 'Entregas', titulo: 'Dashboard de entregas', icono: Timer, permiso: 'reportes.ver_dashboard_entregas' },
      { a: '/panel/dashboard/compras', texto: 'Compras', titulo: 'Dashboard de compras', icono: ReceiptText, permiso: 'reportes.ver_dashboard_compras' },
      { a: '/panel/dashboard/clientes', texto: 'Clientes y pagos', titulo: 'Dashboard de clientes', icono: UsersRound, permiso: 'reportes.ver_dashboard_clientes' },
      { a: '/panel/reportes', texto: 'Reportes', icono: BarChart3, permiso: 'reportes.ver_reportes' },
    ],
  },
  {
    grupo: 'Operación',
    items: [
      { a: '/panel/pagos', texto: 'Pagos', icono: Wallet, permiso: 'pagos.view_pago', contador: 'pagos' },
      { a: '/panel/pedidos', texto: 'Pedidos', icono: ShoppingBag, permiso: 'ventas.view_notaventa' },
      { a: '/panel/caja', texto: 'Caja diaria', icono: Banknote, permiso: 'reportes.ver_dashboard_ventas' },
      { a: '/panel/preventas', texto: 'Preventas', icono: CalendarClock, permiso: 'ventas.view_preventa' },
      { a: '/panel/entregas', texto: 'Entregas', icono: Truck, permiso: 'entregas.view_entrega' },
      { a: '/panel/devoluciones', texto: 'Devoluciones', icono: PackageX, permiso: 'ventas.view_devolucion', contador: 'devoluciones' },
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
      { a: '/panel/productos-daniados', texto: 'Productos dañados', icono: Wrench, permiso: 'ventas.view_productodaniado', contador: 'daniados' },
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
      { a: '/panel/qr-cobro', texto: 'QR de cobro', icono: QrCode, permiso: 'pagos.view_qrcobro', contador: 'qr' },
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
