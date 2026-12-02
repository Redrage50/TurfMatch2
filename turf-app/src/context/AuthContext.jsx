import { createContext, useContext, useEffect, useState } from "react";
import { api, setToken, getToken } from "../utils/api";

const AuthContext = createContext(null);
const CACHE_KEY = "turfapp:session";

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY)); } catch { return null; }
}
function writeCache(user) {
  try {
    if (user) localStorage.setItem(CACHE_KEY, JSON.stringify(user));
    else localStorage.removeItem(CACHE_KEY);
  } catch { /* storage unavailable */ }
}

// Roles: "player" | "captain" | "admin". Accounts, passwords and tokens live on the
// backend; the browser only keeps the login token (and a cached copy of the user so
// the page doesn't flash logged-out while the token is re-checked).
export function AuthProvider({ children }) {
  const [user, setUserState] = useState(() => (getToken() ? readCache() : null));

  function setUser(u) {
    setUserState(u);
    writeCache(u);
  }

  // Re-validate the saved token on page load; drop the session if it's expired or invalid.
  useEffect(() => {
    if (!getToken()) return;
    api("/auth/me")
      .then(({ user: fresh }) => setUser(fresh))
      .catch((e) => {
        if (e.status === 401) {
          setToken(null);
          setUser(null);
        }
      });
  }, []);

  async function register({ name, email, password, role, adminCode }) {
    const { token, user: u } = await api("/auth/register", { method: "POST", body: { name, email, password, role, adminCode } });
    setToken(token);
    setUser(u);
    return u;
  }

  async function login({ email, password }) {
    const { token, user: u } = await api("/auth/login", { method: "POST", body: { email, password } });
    setToken(token);
    setUser(u);
    return u;
  }

  function logout() {
    setToken(null);
    setUser(null);
  }

  // The server links a new player/team profile to the account itself; this just refreshes
  // the local copy so the UI reflects it straight away.
  function linkProfile(profileId) {
    if (!user) return;
    setUser({ ...user, profileId });
  }

  return (
    <AuthContext.Provider value={{ user, register, login, logout, linkProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
