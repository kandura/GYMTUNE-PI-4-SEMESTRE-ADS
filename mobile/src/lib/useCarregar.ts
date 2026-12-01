import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

/** Carrega dados toda vez que a tela aparece. Devolve também o "puxar pra atualizar". */
export function useCarregar<T>(buscar: () => Promise<T>) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState("");
  const ref = useRef(buscar);
  ref.current = buscar;
  const recarregar = useCallback(async () => {
    try { setDados(await ref.current()); setErro(""); } catch (e) { setErro((e as Error).message); }
  }, []);
  useFocusEffect(useCallback(() => { void recarregar(); }, [recarregar]));
  return { dados, erro, recarregar };
}
