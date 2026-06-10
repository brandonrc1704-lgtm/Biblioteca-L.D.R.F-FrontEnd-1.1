import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full',
  },
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login.page')
      .then(m => m.LoginPage)
  },
  {
    path: 'registro-cliente',
    loadComponent: () => import('./pages/registro-solicitante/registro-cliente.page')
      .then(m => m.RegistroClientePage)
  },

  // ─── CLIENTE ───────────────────────────────
  {
    path: 'cliente/list-comics',
    loadComponent: () => import('./pages/list-equipo/list-comics.page')
      .then(m => m.ListComicsPage)
  },
  {
    path: 'cliente/dashboard',
    loadComponent: () => import('./pages/solicitante/dashboard/dashboard.page')
      .then(m => m.ClienteDashboardPage)
  },
  {
    path: 'cliente/detail-comics/:id',
    loadComponent: () => import('./pages/detail-equipo/detail-comics.page')
      .then(m => m.DetailComicsPage)
  },
  {
    path: 'cliente/carrito',
    loadComponent: () => import('./pages/solicitante/carrito/carrito.page')
      .then(m => m.CarritoPage)
  },
  {
    path: 'cliente/mis-compras',
    loadComponent: () => import('./pages/solicitante/mis-compras/mis-compras.page')
      .then(m => m.MisComprasPage)
  },

  // ─── ADMIN ─────────────────────────────────
  {
    path: 'admin/dashboard',
    loadComponent: () => import('./pages/admin/dashboard/dashboard.page')
      .then(m => m.DashboardPage)
  },
  {
    path: 'admin/gestion-comics',
    loadComponent: () => import('./pages/admin/gestion-biblioteca/gestion-comics.page')
      .then(m => m.GestionComicsPage)
  },
  {
    path: 'admin/gestion-comics-form',
    loadComponent: () => import('./pages/admin/gestion-biblioteca-form/gestion-comics-form.page')
      .then(m => m.GestionComicsFormPage)
  },
  {
    path: 'admin/gestion-comics-form/:id',
    loadComponent: () => import('./pages/admin/gestion-biblioteca-form/gestion-comics-form.page')
      .then(m => m.GestionComicsFormPage)
  },
  {
    path: 'admin/gestion-proveedores',
    loadComponent: () => import('./pages/admin/gestion-proveedores/gestion-proveedores.page')
      .then(m => m.GestionProveedoresPage)
  },
  {
    path: 'admin/gestion-proveedores-form',
    loadComponent: () => import('./pages/admin/gestion-proveedores-form/gestion-proveedores-form.page')
      .then(m => m.GestionProveedoresFormPage)
  },
  {
    path: 'admin/gestion-proveedores-form/:id',
    loadComponent: () => import('./pages/admin/gestion-proveedores-form/gestion-proveedores-form.page')
      .then(m => m.GestionProveedoresFormPage)
  },
  {
    path: 'admin/solicitud-proveedores',
    loadComponent: () => import('./pages/admin/solicitud-equipo/solicitud-proveedores.page')
      .then(m => m.SolicitudProveedoresPage)
  },
  {
    path: 'admin/solicitud-proveedores-form',
    loadComponent: () => import('./pages/admin/solicitud-equipo-form/solicitud-proveedores-form.page')
      .then(m => m.SolicitudProveedoresFormPage)
  },
  {
    path: 'admin/solicitud-proveedores-form/:id',
    loadComponent: () => import('./pages/admin/solicitud-equipo-form/solicitud-proveedores-form.page')
      .then(m => m.SolicitudProveedoresFormPage)
  },
  {
    path: 'admin/recibir-pedidos',
    loadComponent: () => import('./pages/admin/recibir-pedidos/recibir-pedidos.page')
      .then(m => m.RecibirPedidosPage)
  },
  {
    path: 'admin/gestion-usuarios',
    loadComponent: () => import('./pages/admin/gestion-usuarios/gestion-usuarios.page')
      .then(m => m.GestionUsuariosPage)
  },
  {
    path: 'admin/gestion-ventas',
    loadComponent: () => import('./pages/admin/gestion-prestamos/gestion-ventas.page')
      .then(m => m.GestionVentasPage)
  },
  {
    path: 'admin/descargas',
    loadComponent: () => import('./pages/admin/descargas/descargas.page')
      .then(m => m.DescargasPage)
  },
  {
    path: 'admin/sanciones',
    loadComponent: () => import('./pages/admin/sanciones/sanciones.page')
      .then(m => m.SancionesPage)
  },
  {
    path: 'admin/horarios',
    loadComponent: () => import('./pages/admin/horarios/horarios.page')
      .then(m => m.HorariosPage)
  },

  // ─── PERSONAL DE BIBLIOTECA ──────────────────────────────
  {
    path: 'biblioteca/punto-solicitud',
    loadComponent: () => import('./pages/administrador-biblioteca/punto-venta/punto-venta.page')
      .then(m => m.PuntoVentaPage)
  },
  {
    path: 'biblioteca/punto-venta',
    redirectTo: 'biblioteca/punto-solicitud',
    pathMatch: 'full'
  },
  {
    path: 'vendedor/punto-venta',
    redirectTo: 'biblioteca/punto-solicitud',
    pathMatch: 'full'
  },
  {
    path: 'biblioteca/mis-ventas',
    loadComponent: () => import('./pages/administrador-biblioteca/mis-ventas/mis-ventas.page')
      .then(m => m.MisVentasPage)
  },
  {
    path: 'vendedor/mis-ventas',
    redirectTo: 'biblioteca/mis-ventas',
    pathMatch: 'full'
  }
];

/*
Admin bootstrap: admin@biblioteca.com admin123
Maestro: usar cuentas creadas en Gestion de Usuarios
Estudiante: usar cuentas creadas desde el registro
*/
