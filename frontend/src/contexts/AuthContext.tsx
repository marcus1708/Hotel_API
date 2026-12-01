import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import api, { resetApiSession } from "../services/api";
import { apiMessage, notify } from "../services/notifications";

type User = { nome?: string; email?: string };
type AuthContextType = { token: string | null; usuario: User | null; login: (email: string, senha: string) => Promise<void>; logout: () => void };
const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("token"));
  const [usuario, setUsuario] = useState<User | null>(() => {
    try { const value = localStorage.getItem("usuario"); return value ? JSON.parse(value) : null; } catch { return null; }
  });
  useEffect(() => {
    const syncSession = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key !== "token" && event.key !== "usuario" && event.key !== null)) return;
      if (event.key === "token" || event.key === null) {
        resetApiSession();
        setToken(localStorage.getItem("token"));
      }
      try { const value = localStorage.getItem("usuario"); setUsuario(value ? JSON.parse(value) : null); } catch { setUsuario(null); }
    };
    window.addEventListener("storage", syncSession);
    return () => window.removeEventListener("storage", syncSession);
  }, []);
  const login = async (email: string, senha: string) => {
    resetApiSession();
    const response = await api.post("/login", { email, senha }, { suppressSuccessMessage: true });
    const receivedToken = response.data.token as string | undefined;
    if (typeof receivedToken !== "string" || !receivedToken.trim()) throw new Error("A resposta do login não retornou um token.");
    const normalized = receivedToken.startsWith("Bearer ") ? receivedToken : `Bearer ${receivedToken}`;
    const user = response.data.usuario || response.data.user || { email, nome: response.data.nome };
    localStorage.setItem("token", normalized); localStorage.setItem("usuario", JSON.stringify(user));
    setToken(normalized); setUsuario(user);
    const message = apiMessage(response.data);
    if (message) notify(message);
  };
  const logout = () => { resetApiSession(); localStorage.removeItem("token"); localStorage.removeItem("usuario"); setToken(null); setUsuario(null); };
  const value = useMemo(() => ({ token, usuario, login, logout }), [token, usuario]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error("useAuth deve ser usado dentro de AuthProvider"); return value; }
