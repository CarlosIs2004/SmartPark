/** Image of a camera as Parqueo stores it: JPEG in base64. */
export function Foto({ imagen, texto }: { imagen: string; texto: string }) {
  return (
    <img
      className="foto"
      src={`data:image/jpeg;base64,${imagen}`}
      alt={texto}
    />
  );
}
