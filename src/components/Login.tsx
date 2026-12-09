import { useState, type FormEvent } from "react";
import { login } from "../lib/auth";

export function Login({ onSuccess }: { onSuccess: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    if (await login(email, password)) onSuccess();
    else setError("E-mail ou senha incorretos.");
    setBusy(false);
  }

  return (
    <form className="login" onSubmit={submit}>
      <h2>Acesso do moderador</h2>
      <p className="muted">A lista de moradores só pode ser vista e alterada pelo moderador.</p>
      <label className="field">
        <span>E-mail</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
      </label>
      <label className="field">
        <span>Senha</span>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={busy}>
        Entrar
      </button>
    </form>
  );
}
