import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';

/**
 * Points the app at the test database and rebuilds it from the real SQL files.
 * The database name is fixed so a test run can never erase parqueo_db.
 */
export async function recrearBaseDePruebas(): Promise<void> {
  process.env.DB_NAME = 'parqueo_test';
  if (!process.env.DB_PASSWORD) {
    throw new Error('Falta DB_PASSWORD: copiar .env.example a .env');
  }

  const cliente = new Client({
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 5436),
    user: process.env.DB_USER ?? 'parqueo',
    password: process.env.DB_PASSWORD,
    database: 'parqueo_test',
  });
  await cliente.connect();
  try {
    await cliente.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    const carpeta = join(__dirname, '../database');
    const archivos = readdirSync(carpeta)
      .filter((nombre) => nombre.endsWith('.sql') && !nombre.startsWith('00_'))
      .sort();
    for (const archivo of archivos) {
      await cliente.query(readFileSync(join(carpeta, archivo), 'utf8'));
    }
  } finally {
    await cliente.end();
  }
}
