import { IconoEditar } from "./AccionesFila";

type Props = {
  imagen: string | null;
  ocupado?: boolean;
  onArchivo: (archivo: File) => void;
};

export function CambiarFoto({ imagen, ocupado = false, onArchivo }: Props) {
  return (
    <div className="foto-producto">
      {imagen ? (
        <img className="foto foto-grande" src={`/imagenes/${imagen}`} alt="" />
      ) : (
        <span className="sin-foto sin-foto-grande">Sin foto</span>
      )}
      <label className="texto icono boton-archivo" aria-label="Cambiar foto" title={ocupado ? "Subiendo…" : "Cambiar foto"}>
        {ocupado ? "…" : <IconoEditar />}
        <input
          type="file"
          accept="image/*"
          hidden
          disabled={ocupado}
          onChange={(evento) => {
            const archivo = evento.target.files?.[0];
            evento.target.value = "";
            if (archivo) onArchivo(archivo);
          }}
        />
      </label>
    </div>
  );
}
