import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

export function Qr({ texto }: { texto: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let vigente = true;
    void QRCode.toString(texto, {
      type: 'svg',
      margin: 1,
      color: { dark: '#0f2a4a' },
    }).then((s) => vigente && setSvg(s));
    return () => {
      vigente = false;
    };
  }, [texto]);
  return (
    <div
      className="qr"
      role="img"
      aria-label="Código QR para abrir la solicitud en el celular"
      data-enlace={texto}
      // The library builds this SVG from squares only; the text is never in it.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
