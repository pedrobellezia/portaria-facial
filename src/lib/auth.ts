/**
 * Moderador único e fixo. Não existe cadastro de novos moderadores.
 * A senha fica só como hash SHA-256 no código.
 */
const ADMIN_EMAIL = "admin@gmail.com";
const ADMIN_PASSWORD_SHA256 = "8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918";
const SESSION_KEY = "portaria:moderador";

async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function login(email: string, password: string): Promise<boolean> {
  const ok = email.trim().toLowerCase() === ADMIN_EMAIL && (await sha256(password)) === ADMIN_PASSWORD_SHA256;
  if (ok) sessionStorage.setItem(SESSION_KEY, "1");
  return ok;
}

export function isLoggedIn(): boolean {
  return sessionStorage.getItem(SESSION_KEY) === "1";
}

export function logout(): void {
  sessionStorage.removeItem(SESSION_KEY);
}
