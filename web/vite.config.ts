import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const servicio = (target: string, prefijo: string) => ({
  target,
  changeOrigin: true,
  rewrite: (ruta: string) => ruta.slice(prefijo.length),
});

// Same prefixes the API gateway will use, so the app never knows the services.
const proxy = {
  '/api/identidad': servicio(
    process.env.IDENTIDAD_URL ?? 'http://127.0.0.1:3000',
    '/api/identidad',
  ),
  '/api/parqueo': servicio(
    process.env.PARQUEO_URL ?? 'http://127.0.0.1:3001',
    '/api/parqueo',
  ),
  '/api/mapas': servicio(
    process.env.MAPAS_URL ?? 'http://127.0.0.1:3002',
    '/api/mapas',
  ),
};

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy },
  preview: { port: 4173, proxy },
  test: { include: ['src/**/*.test.ts'] },
});
