import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';

type Tono = 'info' | 'error';
const Contexto = createContext<(texto: string, tono?: Tono) => void>(() => {});

export const useAviso = () => useContext(Contexto);

/** Short message at the bottom of the screen, read aloud by screen readers. */
export function ProveedorAviso({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<{ texto: string; tono: Tono } | null>(
    null,
  );
  const reloj = useRef<number>(undefined);
  const avisar = useCallback((texto: string, tono: Tono = 'info') => {
    setAviso({ texto, tono });
    window.clearTimeout(reloj.current);
    reloj.current = window.setTimeout(() => setAviso(null), 5000);
  }, []);
  return (
    <Contexto value={avisar}>
      {children}
      <div className="avisos" role="status" aria-live="polite">
        {aviso && <div className={`aviso ${aviso.tono}`}>{aviso.texto}</div>}
      </div>
    </Contexto>
  );
}
