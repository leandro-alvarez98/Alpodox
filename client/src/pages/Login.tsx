import { useState, type FormEvent } from "react";
import { iniciarSesion } from "../api";

export function Login({ alEntrar }: { alEntrar: () => void }) {
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function entrar(evento: FormEvent) {
    evento.preventDefault();
    setEnviando(true);
    setError("");
    try {
      await iniciarSesion(clave);
      alEntrar();
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : "No se pudo iniciar sesión.");
      setEnviando(false);
    }
  }

  return (
    <div className="login">
      <form className="formulario login-caja" onSubmit={entrar}>
        <h1>Alpodox</h1>
        <p className="nota">Ingresá la contraseña del equipo.</p>
        <label>
          Contraseña
          <input
            type="password"
            autoComplete="current-password"
            autoFocus
            value={clave}
            onChange={(evento) => setClave(evento.target.value)}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="boton" type="submit" disabled={enviando || !clave}>
          {enviando ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </div>
  );
}
