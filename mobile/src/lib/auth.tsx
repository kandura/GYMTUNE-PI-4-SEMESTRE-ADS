import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { sessao as login } from "./api";
import type { Usuario } from "./types";

interface AuthCtx {
  pronto: boolean;
  usuario: Usuario | null;
  entrar: (token: string, u: Usuario) => Promise<void>;
  sair: () => Promise<void>;
}
const Ctx = createContext<AuthCtx | null>(null);
export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth precisa estar dentro do AuthProvider");
  return c;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [pronto, setPronto] = useState(false);
  const [usuario, setUsuario] = useState<Usuario | null>(null);

  useEffect(() => {
    login.carregar().then(() => setUsuario(login.token ? login.user : null)).finally(() => setPronto(true));
    login.onExpire(() => setUsuario(null));
    return () => login.onExpire(null);
  }, []);

  const entrar = useCallback(async (token: string, u: Usuario) => { await login.salvar(token, u); setUsuario(u); }, []);
  const sair = useCallback(async () => { await login.sair(); setUsuario(null); }, []);
  const valor = useMemo(() => ({ pronto, usuario, entrar, sair }), [pronto, usuario, entrar, sair]);
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
