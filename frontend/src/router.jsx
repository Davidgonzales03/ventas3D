import { createBrowserRouter, redirect } from 'react-router'

import { RequiereSesion } from '@/auth/Guardias'
import PantallaCarga from '@/components/ui/PantallaCarga'
import RaizLayout from '@/layouts/RaizLayout'
import TiendaLayout from '@/layouts/TiendaLayout'
import ErrorRuta from '@/pages/ErrorRuta'
import NoEncontrado from '@/pages/NoEncontrado'
import Inicio from '@/pages/tienda/inicio/Inicio'
import { MENU_PANEL } from '@/panel/menu'

// Las páginas se descargan recién cuando se visitan (el inicio y la estructura de la tienda vienen de entrada).
// `pagina(import)` arma el `lazy` de React Router; con `sesion` la envuelve en RequiereSesion.
const pagina = (importar, sesion) => async () => {
  const { default: Pagina } = await importar()
  return sesion ? { element: <RequiereSesion tipo={sesion}><Pagina /></RequiereSesion> } : { Component: Pagina }
}

// Página de cada sección del menú del panel (`detalle` = ruta /:id). Cada ruta exige el permiso de su sección.
const PAGINAS_PANEL = {
  '/panel/pagos': { lista: () => import('@/pages/panel/operacion/Pagos') },
  '/panel/pedidos': { lista: () => import('@/pages/panel/operacion/Pedidos'), detalle: () => import('@/pages/panel/operacion/Pedido') },
  '/panel/preventas': { lista: () => import('@/pages/panel/operacion/Preventas'), detalle: () => import('@/pages/panel/operacion/PreventaDetalle') },
  '/panel/entregas': { lista: () => import('@/pages/panel/operacion/Entregas'), detalle: () => import('@/pages/panel/operacion/Entrega') },
  '/panel/devoluciones': { lista: () => import('@/pages/panel/operacion/Devoluciones') },
  '/panel/caja': { lista: () => import('@/pages/panel/operacion/Caja') },
  '/panel/productos-daniados': { lista: () => import('@/pages/panel/inventario/ProductosDaniados') },
  '/panel/productos': { lista: () => import('@/pages/panel/catalogo/Productos'), detalle: () => import('@/pages/panel/catalogo/ProductoEditor') },
  '/panel/categorias': { lista: () => import('@/pages/panel/catalogo/Categorias') },
  '/panel/marcas': { lista: () => import('@/pages/panel/catalogo/Marcas') },
  '/panel/unidades': { lista: () => import('@/pages/panel/catalogo/Unidades') },
  '/panel/stock': { lista: () => import('@/pages/panel/inventario/Stock') },
  '/panel/ingresos': { lista: () => import('@/pages/panel/inventario/Ingresos') },
  '/panel/egresos': { lista: () => import('@/pages/panel/inventario/Egresos') },
  '/panel/almacenes': { lista: () => import('@/pages/panel/inventario/Almacenes') },
  '/panel/compras': { lista: () => import('@/pages/panel/compras/Compras') },
  '/panel/proveedores': { lista: () => import('@/pages/panel/compras/Proveedores') },
  '/panel/usuarios': { lista: () => import('@/pages/panel/admin/Usuarios') },
  '/panel/clientes': { lista: () => import('@/pages/panel/admin/Clientes') },
  '/panel/roles': { lista: () => import('@/pages/panel/admin/Roles') },
  '/panel/tarifas': { lista: () => import('@/pages/panel/admin/Tarifas') },
  '/panel/terminales': { lista: () => import('@/pages/panel/admin/Terminales') },
  '/panel/qr-cobro': { lista: () => import('@/pages/panel/admin/QrCobro') },
  '/panel/reportes': { lista: () => import('@/pages/panel/admin/Reportes') },
  '/panel/dashboard/inventario': { lista: () => import('@/pages/panel/dashboards/Inventario') },
  '/panel/dashboard/entregas': { lista: () => import('@/pages/panel/dashboards/Entregas') },
  '/panel/dashboard/compras': { lista: () => import('@/pages/panel/dashboards/Compras') },
  '/panel/dashboard/clientes': { lista: () => import('@/pages/panel/dashboards/Clientes') },
}
const rutasPanel = MENU_PANEL.flatMap((g) => g.items)
  .filter((item) => item.a !== '/panel')
  .flatMap((item) => {
    const { lista, detalle } = PAGINAS_PANEL[item.a]
    const handle = { permiso: item.permiso }
    return [
      { path: item.a, lazy: pagina(lista), handle },
      ...(detalle ? [{ path: `${item.a}/:id`, lazy: pagina(detalle), handle }] : []),
    ]
  })

export const router = createBrowserRouter([
  {
    element: <RaizLayout />,
    errorElement: <ErrorRuta />,
    hydrateFallbackElement: <PantallaCarga />,
    children: [
      {
        // Tienda pública + cuenta del cliente
        element: <TiendaLayout />,
        children: [
          { path: '/', element: <Inicio />, handle: { titulo: 'Tecnología que se ve en 3D' } },
          { path: '/catalogo', lazy: pagina(() => import('@/pages/tienda/catalogo/Catalogo')), handle: { titulo: 'Productos' } },
          { path: '/producto/:slug', lazy: pagina(() => import('@/pages/tienda/producto/Producto')) },
          { path: '/preventa', lazy: pagina(() => import('@/pages/tienda/Preventa')), handle: { titulo: 'Preventas' } },
          { path: '/envios', lazy: pagina(() => import('@/pages/tienda/Envios')), handle: { titulo: 'Envíos y tarifas' } },
          { path: '/carrito', lazy: pagina(() => import('@/pages/tienda/Carrito')), handle: { titulo: 'Carrito' } },
          { path: '/checkout', lazy: pagina(() => import('@/pages/tienda/checkout/Checkout'), 'cliente'), handle: { titulo: 'Finalizar compra' } },
          { path: '/pagar/:id', lazy: pagina(() => import('@/pages/tienda/Pagar'), 'cliente'), handle: { titulo: 'Pagar' } },
          {
            path: '/mi-cuenta',
            lazy: pagina(() => import('@/pages/cuenta/CuentaLayout'), 'cliente'),
            handle: { titulo: 'Mi cuenta' },
            children: [
              // Redirige antes de pintar (un <Navigate> dentro de la animación dejaba la página vacía)
              { index: true, loader: () => redirect('/mi-cuenta/pedidos'), Component: () => null },
              { path: 'pedidos', lazy: pagina(() => import('@/pages/cuenta/MisPedidos')), handle: { titulo: 'Mis pedidos' } },
              { path: 'pedidos/:id', lazy: pagina(() => import('@/pages/cuenta/DetallePedido')), handle: { titulo: 'Mi pedido' } },
              { path: 'preventas', lazy: pagina(() => import('@/pages/cuenta/MisPreventas')), handle: { titulo: 'Mis preventas' } },
              { path: 'preventas/:id', lazy: pagina(() => import('@/pages/cuenta/DetallePreventa')), handle: { titulo: 'Mi reserva' } },
              { path: 'perfil', lazy: pagina(() => import('@/pages/cuenta/Perfil')), handle: { titulo: 'Mi perfil' } },
            ],
          },
          { path: '*', element: <NoEncontrado />, handle: { titulo: 'Página no encontrada' } },
        ],
      },
      {
        // Ingresar / crear cuenta (pantalla dividida, solo sin sesión)
        lazy: pagina(() => import('@/layouts/AccesoLayout')),
        children: [
          { path: '/ingresar', lazy: pagina(() => import('@/pages/acceso/Ingresar')), handle: { titulo: 'Ingresar' } },
          { path: '/registro', lazy: pagina(() => import('@/pages/acceso/Registro')), handle: { titulo: 'Crear cuenta' } },
          { path: '/recuperar', lazy: pagina(() => import('@/pages/acceso/Recuperar')), handle: { titulo: 'Recuperar contraseña' } },
          { path: '/restablecer/:uid/:token', lazy: pagina(() => import('@/pages/acceso/Restablecer')), handle: { titulo: 'Contraseña nueva' } },
        ],
      },
      {
        // Panel administrativo: barra lateral según los permisos del rol (el título lo pone PanelLayout)
        path: '/panel',
        lazy: pagina(() => import('@/layouts/PanelLayout'), 'personal'),
        children: [
          { index: true, lazy: pagina(() => import('@/pages/panel/Dashboard')) },
          ...rutasPanel,
          { path: '*', element: <NoEncontrado /> },
        ],
      },
    ],
  },
])
