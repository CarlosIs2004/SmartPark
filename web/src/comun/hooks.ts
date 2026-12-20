import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorApi, mensajeDe } from '../api/cliente';
import { useAviso } from './Aviso';

/**
 * Asks again every few seconds. An answer older than the last one shown is
 * ignored, and a failure keeps the previous data on the screen.
 */
export function useConsulta<T>(
  consultar: () => Promise<T>,
  cadaMs = 3000,
  alFallar?: (error: ErrorApi) => void,
) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<ErrorApi | null>(null);
  const turno = useRef(0);
  const visto = useRef(0);
  const fallar = useRef(alFallar);
  fallar.current = alFallar;

  const recargar = useCallback(async () => {
    const mio = ++turno.current;
    try {
      const nuevos = await consultar();
      if (mio < visto.current) return;
      visto.current = mio;
      setDatos(nuevos);
      setError(null);
    } catch (e) {
      if (mio < visto.current || !(e instanceof ErrorApi)) return;
      visto.current = mio;
      setError(e);
      fallar.current?.(e);
    }
  }, [consultar]);

  useEffect(() => {
    void recargar();
    const reloj = setInterval(() => void recargar(), cadaMs);
    return () => {
      clearInterval(reloj);
      visto.current = turno.current + 1; // ignores answers still on their way
      turno.current = visto.current;
    };
  }, [recargar, cadaMs]);

  return { datos, error, recargar, setDatos };
}

/** Runs one action at a time and shows its error. */
export function useAccion(alFallar?: (error: unknown) => void) {
  const [ocupado, setOcupado] = useState(false);
  const enCurso = useRef(false);
  const avisar = useAviso();

  const ejecutar = async (accion: () => Promise<unknown>, exito?: string) => {
    if (enCurso.current) return false;
    enCurso.current = true;
    setOcupado(true);
    try {
      await accion();
      if (exito) avisar(exito);
      return true;
    } catch (error) {
      avisar(mensajeDe(error), 'error');
      alFallar?.(error);
      return false;
    } finally {
      enCurso.current = false;
      setOcupado(false);
    }
  };
  return { ejecutar, ocupado };
}

/** Current time, refreshed every second, for countdowns. */
export function useAhora() {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(reloj);
  }, []);
  return ahora;
}
