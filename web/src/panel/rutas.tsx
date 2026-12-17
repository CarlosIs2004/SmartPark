import type { RouteObject } from 'react-router';
import { Configuracion } from './Configuracion';
import { General } from './General';
import { Mensuales } from './Mensuales';
import { Pagos } from './Pagos';
import { Panel } from './Panel';
import { Placas } from './Placas';
import { Salidas } from './Salidas';
import { Simulacion } from './Simulacion';

export const RUTAS_PANEL: RouteObject = {
  path: '/panel',
  element: <Panel />,
  children: [
    { index: true, element: <General /> },
    { path: 'placas', element: <Placas /> },
    { path: 'pagos', element: <Pagos /> },
    { path: 'salidas', element: <Salidas /> },
    { path: 'mensuales', element: <Mensuales /> },
    { path: 'simulacion', element: <Simulacion /> },
    { path: 'configuracion', element: <Configuracion /> },
  ],
};
