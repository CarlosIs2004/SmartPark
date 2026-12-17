import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  RouterProvider,
} from 'react-router';
import { ProveedorAviso } from './comun/Aviso';
import { RequiereEncargado } from './comun/SesionEncargado';
import { AbrirQr } from './conductor/AbrirQr';
import { Inicio } from './conductor/Inicio';
import { PaginaEstancia } from './conductor/PaginaEstancia';
import { Cuenta } from './cuenta/Cuenta';
import { PantallaEntrada } from './entrada/PantallaEntrada';
import { RUTAS_PANEL } from './panel/rutas';
import './estilos.css';

const ConEncargado = () => (
  <RequiereEncargado>
    <Outlet />
  </RequiereEncargado>
);

const router = createBrowserRouter([
  { path: '/', element: <Inicio /> },
  { path: '/c', element: <AbrirQr /> },
  { path: '/estancia', element: <PaginaEstancia /> },
  { path: '/cuenta', element: <Cuenta /> },
  {
    element: <ConEncargado />,
    children: [{ path: '/entrada', element: <PantallaEntrada /> }, RUTAS_PANEL],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <ProveedorAviso>
      <RouterProvider router={router} />
    </ProveedorAviso>
  </StrictMode>,
);
