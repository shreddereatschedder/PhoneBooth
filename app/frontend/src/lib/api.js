const BUILD_BACKEND = process.env.REACT_APP_BACKEND_URL || null;
const RUNTIME_BACKEND = (typeof window !== "undefined" && window._env_ && window._env_.BACKEND_URL) || null;
const ORIGIN = (typeof window !== "undefined" && window.location && window.location.origin) || "http://localhost:8000";
const BACKEND_URL = RUNTIME_BACKEND || BUILD_BACKEND || ORIGIN;
export const API = `${BACKEND_URL.replace(/\/$/, '')}/api`;

export async function createRoom() {
  const res = await fetch(`${API}/rooms`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to create room");
  return res.json();
}

export async function checkRoom(code) {
  const res = await fetch(`${API}/rooms/${encodeURIComponent(code)}`);
  if (!res.ok) return null;
  return res.json();
}

export function buildWsUrl(code, role) {
  const u = new URL(BACKEND_URL);
  const proto = u.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${u.host}/api/ws/${encodeURIComponent(code)}?role=${role}`;
}
