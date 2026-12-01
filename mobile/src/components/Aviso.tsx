import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";
import { Animated, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cor, raio } from "../lib/theme";

type Tipo = "ok" | "err" | "";
const Ctx = createContext<(msg: string, tipo?: Tipo) => void>(() => undefined);
export const useAviso = () => useContext(Ctx);

/** Mensagenzinha que aparece no topo por uns segundos (igual ao "toast" do site). */
export function AvisoProvider({ children }: { children: ReactNode }) {
  const ins = useSafeAreaInsets();
  const [msg, setMsg] = useState<{ t: string; tipo: Tipo } | null>(null);
  const op = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const avisar = useCallback((t: string, tipo: Tipo = "") => {
    setMsg({ t, tipo });
    if (timer.current) clearTimeout(timer.current);
    Animated.timing(op, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    timer.current = setTimeout(() => Animated.timing(op, { toValue: 0, duration: 250, useNativeDriver: true }).start(() => setMsg(null)), tipo === "err" ? 6000 : 3500);
  }, [op]);
  return (
    <Ctx.Provider value={avisar}>
      {children}
      {msg ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: ins.top + 8, left: 14, right: 14, opacity: op, backgroundColor: "#262626",
          borderRadius: raio.md, padding: 14, borderLeftWidth: 4, borderLeftColor: msg.tipo === "err" ? cor.vermelho : msg.tipo === "ok" ? cor.verde : cor.laranja, elevation: 10, zIndex: 100 }}>
          <Text style={{ color: cor.texto, fontSize: 14 }}>{msg.t}</Text>
        </Animated.View>
      ) : null}
    </Ctx.Provider>
  );
}
