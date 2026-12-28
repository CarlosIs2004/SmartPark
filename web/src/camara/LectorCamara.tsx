import { useEffect, useRef, useState } from 'react';
import type { PSM, Worker } from 'tesseract.js';
import { aJpeg } from './imagen';
import { extraerPlaca } from './placa';

type Estado = 'apagada' | 'encendiendo' | 'lista' | 'leyendo';

let motor: Promise<Worker> | null = null;

/** Loads the OCR engine once, from /ocr (copied by scripts/copiar-ocr.mjs). */
function motorOcr(): Promise<Worker> {
  motor ??= import('tesseract.js').then(async ({ createWorker }) => {
    const worker = await createWorker('eng', 1, {
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr',
      langPath: '/ocr',
    });
    await worker.setParameters({
      tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789- ',
    });
    return worker;
  });
  motor.catch(() => (motor = null));
  return motor;
}

/** Grey, high-contrast copy of the frame: OCR reads plates better this way. */
function prepararImagen(
  origen: CanvasImageSource,
  ancho: number,
  alto: number,
) {
  const lienzo = document.createElement('canvas');
  const escala = Math.min(1, 1280 / ancho);
  lienzo.width = Math.round(ancho * escala);
  lienzo.height = Math.round(alto * escala);
  const ctx = lienzo.getContext('2d')!;
  ctx.filter = 'grayscale(1) contrast(1.6)';
  ctx.drawImage(origen, 0, 0, lienzo.width, lienzo.height);
  return lienzo;
}

/**
 * RE-08: reads the plate with the computer's camera (or a photo) and OCR in
 * the browser. The attendant checks the result before sending it; when no
 * plate is recognized, the plate is typed by hand as before. The image and its
 * plate (null when not recognized) arrive together, once it has been read.
 * With `soloImagen` it does not look for a plate.
 */
export function LectorCamara({
  onImagen,
  onLeyendo,
  soloImagen = false,
  etiqueta,
}: {
  onImagen: (imagen: string, placa: string | null) => void;
  onLeyendo?: (leyendo: boolean) => void;
  soloImagen?: boolean;
  etiqueta: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const flujo = useRef<MediaStream | null>(null);
  const [estado, setEstado] = useState<Estado>('apagada');
  const [mensaje, setMensaje] = useState('');

  const apagar = () => {
    flujo.current?.getTracks().forEach((t) => t.stop());
    flujo.current = null;
    setEstado('apagada');
  };

  useEffect(() => apagar, []);

  const encender = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMensaje(
        'Este navegador no permite usar la cámara aquí (requiere localhost o HTTPS). Use una foto o escriba la placa.',
      );
      return;
    }
    setEstado('encendiendo');
    setMensaje('');
    try {
      flujo.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 } },
        audio: false,
      });
      setEstado('lista');
      if (!soloImagen) void motorOcr();
    } catch {
      setEstado('apagada');
      setMensaje(
        'No se pudo abrir la cámara (permiso denegado o no hay cámara). Use una foto o escriba la placa.',
      );
    }
  };

  useEffect(() => {
    if (estado === 'lista' && video.current && flujo.current) {
      if (video.current.srcObject !== flujo.current) {
        video.current.srcObject = flujo.current;
        void video.current.play().catch(() => undefined);
      }
    }
  }, [estado]);

  const usar = async (
    origen: CanvasImageSource,
    ancho: number,
    alto: number,
  ) => {
    const imagen = aJpeg(origen, ancho, alto);
    if (soloImagen) return onImagen(imagen, null);
    onLeyendo?.(true);
    const placa = await leer(prepararImagen(origen, ancho, alto));
    onImagen(imagen, placa);
    onLeyendo?.(false);
  };

  const leer = async (imagen: HTMLCanvasElement): Promise<string | null> => {
    const anterior = estado;
    setEstado('leyendo');
    setMensaje('Leyendo la placa…');
    try {
      const worker = await motorOcr();
      // First the whole frame; then as a single block of text, which reads a
      // close-up plate better.
      let placa: string | null = null;
      for (const modo of ['3', '6'] as const) {
        await worker.setParameters({
          tessedit_pageseg_mode: modo as PSM,
        });
        placa = extraerPlaca((await worker.recognize(imagen)).data.text);
        if (placa) break;
      }
      if (placa) {
        setMensaje(`Placa reconocida: ${placa}. Revísela antes de enviarla.`);
      } else {
        setMensaje(
          'No se reconoció una placa. Acerque la placa a la cámara o escríbala a mano.',
        );
      }
      return placa;
    } catch {
      setMensaje(
        'No se pudo cargar el lector de placas. Escriba la placa a mano.',
      );
      return null;
    } finally {
      setEstado(anterior);
    }
  };

  // The camera can take a moment to deliver its first frame after it opens.
  const capturar = async () => {
    const v = video.current;
    for (let i = 0; v && (v.readyState < 2 || !v.videoWidth) && i < 50; i++) {
      await new Promise((listo) => setTimeout(listo, 100));
    }
    if (!v?.videoWidth) {
      setMensaje('La cámara aún no muestra imagen. Intente de nuevo.');
      return;
    }
    void usar(v, v.videoWidth, v.videoHeight);
  };

  const desdeFoto = async (archivo: File | undefined) => {
    if (!archivo) return;
    try {
      const mapa = await createImageBitmap(archivo);
      void usar(mapa, mapa.width, mapa.height);
    } catch {
      setMensaje('No se pudo abrir la foto. Elija otra imagen.');
    }
  };

  return (
    <div className="lector-camara">
      {estado !== 'apagada' && estado !== 'encendiendo' && flujo.current && (
        <video
          ref={video}
          muted
          playsInline
          aria-label={`Vista de la ${etiqueta}`}
        />
      )}
      <div className="acciones-camara">
        {flujo.current ? (
          <>
            <button
              type="button"
              className="boton"
              disabled={estado === 'leyendo'}
              onClick={() => void capturar()}
            >
              {soloImagen ? 'Capturar imagen' : 'Capturar y leer placa'}
            </button>
            <button type="button" className="boton secundario" onClick={apagar}>
              Apagar cámara
            </button>
          </>
        ) : (
          <button
            type="button"
            className="boton"
            disabled={estado === 'encendiendo'}
            onClick={() => void encender()}
          >
            Usar la cámara del computador
          </button>
        )}
        <label className="boton secundario">
          {soloImagen ? 'Usar una foto' : 'Leer de una foto'}
          <input
            type="file"
            accept="image/*"
            hidden
            disabled={estado === 'leyendo'}
            onChange={(e) => {
              void desdeFoto(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {mensaje && (
        <p className="menor" role="status">
          {mensaje}
        </p>
      )}
    </div>
  );
}
