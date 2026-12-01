import { Ionicons } from "@expo/vector-icons";
import { type ReactNode, useCallback, useState } from "react";
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput,
  type TextInputProps, View, type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cor, raio } from "../lib/theme";
import { MiniPlayer } from "./MiniPlayer";

type Icone = keyof typeof Ionicons.glyphMap;

/** Tela padrão: fundo escuro, rolagem, puxar pra atualizar e a barrinha da música embaixo. */
export function Tela({ children, aoAtualizar, comPlayer = true, topo = true }: {
  children: ReactNode; aoAtualizar?: () => Promise<void>; comPlayer?: boolean; topo?: boolean;
}) {
  const ins = useSafeAreaInsets();
  const [atualizando, setAtualizando] = useState(false);
  const puxar = useCallback(async () => {
    if (!aoAtualizar) return;
    setAtualizando(true);
    try { await aoAtualizar(); } finally { setAtualizando(false); }
  }, [aoAtualizar]);
  return (
    <View style={{ flex: 1, backgroundColor: cor.fundo }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingTop: topo ? ins.top + 12 : 16, paddingBottom: 24, gap: 14 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={aoAtualizar ? <RefreshControl refreshing={atualizando} onRefresh={puxar} tintColor={cor.laranja} colors={[cor.laranja]} /> : undefined}
      >
        {children}
      </ScrollView>
      {comPlayer ? <MiniPlayer /> : null}
    </View>
  );
}

export function Titulo({ children, sub, direita }: { children: ReactNode; sub?: string; direita?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={s.h1}>{children}</Text>
        {sub ? <Text style={s.suave}>{sub}</Text> : null}
      </View>
      {direita}
    </View>
  );
}

export function Texto({ children, suave, pequeno, negrito, laranja, verde, style, linhas }: {
  children: ReactNode; suave?: boolean; pequeno?: boolean; negrito?: boolean; laranja?: boolean; verde?: boolean; style?: object; linhas?: number;
}) {
  return (
    <Text numberOfLines={linhas} style={[
      { color: cor.texto, fontSize: pequeno ? 13 : 15 },
      suave && { color: cor.suave }, negrito && { fontWeight: "700" }, laranja && { color: cor.laranja }, verde && { color: cor.verde }, style,
    ]}>{children}</Text>
  );
}

export function Cartao({ children, style, destaque, aoTocar }: { children: ReactNode; style?: ViewStyle; destaque?: boolean; aoTocar?: () => void }) {
  const estilo = [s.cartao, destaque && { borderColor: cor.laranja }, style];
  if (aoTocar) return <Pressable onPress={aoTocar} style={({ pressed }) => [...estilo, pressed && { opacity: 0.85 }]}>{children}</Pressable>;
  return <View style={estilo}>{children}</View>;
}

export function Botao({ texto, aoTocar, tipo = "principal", carregando, desligado, icone, pequeno }: {
  texto: string; aoTocar: () => void; tipo?: "principal" | "normal" | "perigo"; carregando?: boolean; desligado?: boolean; icone?: Icone; pequeno?: boolean;
}) {
  const principal = tipo === "principal";
  const bloqueado = desligado || carregando;
  return (
    <Pressable
      onPress={aoTocar} disabled={bloqueado} accessibilityRole="button"
      style={({ pressed }) => [s.botao, pequeno && { paddingVertical: 9, paddingHorizontal: 14 },
        principal ? { backgroundColor: cor.laranja, borderColor: cor.laranja } : { backgroundColor: cor.cardAlto, borderColor: cor.borda },
        tipo === "perigo" && { borderColor: cor.vermelho },
        bloqueado && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
    >
      {carregando ? <ActivityIndicator color={principal ? "#fff" : cor.laranja} /> : (
        <>
          {icone ? <Ionicons name={icone} size={18} color={principal ? "#fff" : tipo === "perigo" ? cor.vermelho : cor.texto} /> : null}
          <Text style={{ color: principal ? "#fff" : tipo === "perigo" ? cor.vermelho : cor.texto, fontWeight: "700", fontSize: pequeno ? 14 : 16 }}>{texto}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Campo({ rotulo, icone, olho, ...props }: TextInputProps & { rotulo: string; icone?: Icone; olho?: boolean }) {
  const [ver, setVer] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: cor.suave, fontSize: 13, fontWeight: "600" }}>{rotulo}</Text>
      <View style={s.campo}>
        {icone ? <Ionicons name={icone} size={18} color={cor.suave} /> : null}
        <TextInput
          {...props} placeholderTextColor="#6B6B6B" style={{ flex: 1, color: cor.texto, fontSize: 16, paddingVertical: 12 }}
          secureTextEntry={olho ? !ver : props.secureTextEntry}
        />
        {olho ? (
          <Pressable onPress={() => setVer(!ver)} hitSlop={10} accessibilityLabel={ver ? "Esconder senha" : "Mostrar senha"}>
            <Ionicons name={ver ? "eye-off-outline" : "eye-outline"} size={20} color={cor.suave} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function Avatar({ iniciais, cor: c, tam = 40, destaque }: { iniciais: string; cor: string; tam?: number; destaque?: boolean }) {
  return (
    <View style={{ width: tam, height: tam, borderRadius: tam / 2, backgroundColor: c, alignItems: "center", justifyContent: "center",
      borderWidth: destaque ? 2 : 0, borderColor: cor.laranja }}>
      <Text style={{ color: "#111", fontWeight: "800", fontSize: tam * 0.38 }}>{iniciais}</Text>
    </View>
  );
}

export function AvatarPilha({ membros, tam = 30 }: { membros: { iniciais: string; cor: string }[]; tam?: number }) {
  return (
    <View style={{ flexDirection: "row" }}>
      {membros.slice(0, 5).map((m, i) => (
        <View key={i} style={{ marginLeft: i ? -tam * 0.3 : 0, borderRadius: tam, borderWidth: 2, borderColor: cor.card }}>
          <Avatar iniciais={m.iniciais} cor={m.cor} tam={tam} />
        </View>
      ))}
    </View>
  );
}

export function Pilula({ texto, tipo }: { texto: string; tipo: "ok" | "off" | "aviso" | "ao-vivo" }) {
  const c = tipo === "ok" ? cor.verde : tipo === "aviso" ? cor.amarelo : tipo === "ao-vivo" ? cor.laranja : cor.suave;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c + "22", paddingHorizontal: 10, paddingVertical: 4, borderRadius: raio.pill }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c }} />
      <Text style={{ color: c, fontWeight: "700", fontSize: 12 }}>{texto}</Text>
    </View>
  );
}

export function Barra({ valor, fino }: { valor: number; fino?: boolean }) {
  return (
    <View style={{ height: fino ? 5 : 8, backgroundColor: cor.borda, borderRadius: 8, overflow: "hidden" }}>
      <View style={{ width: `${Math.max(0, Math.min(100, valor * 100))}%`, height: "100%", backgroundColor: cor.laranja }} />
    </View>
  );
}

/** Botões de escolher uma opção (ex.: Semana / Mês / Ano). */
export function Opcoes<T extends string>({ valor, opcoes, aoMudar }: { valor: T; opcoes: { v: T; t: string }[]; aoMudar: (v: T) => void }) {
  return (
    <View style={{ flexDirection: "row", backgroundColor: cor.card, borderRadius: raio.pill, padding: 4, borderWidth: 1, borderColor: cor.borda }}>
      {opcoes.map((o) => (
        <Pressable key={o.v} onPress={() => aoMudar(o.v)} accessibilityRole="button" accessibilityState={{ selected: o.v === valor }}
          style={{ flex: 1, paddingVertical: 8, borderRadius: raio.pill, alignItems: "center", backgroundColor: o.v === valor ? cor.laranja : "transparent" }}>
          <Text style={{ color: o.v === valor ? "#fff" : cor.suave, fontWeight: "700", fontSize: 13 }}>{o.t}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Erro({ texto }: { texto: string }) {
  if (!texto) return null;
  return <Text style={{ color: cor.vermelho, fontSize: 14 }}>{texto}</Text>;
}

export function Carregando() {
  return <View style={{ padding: 30 }}><ActivityIndicator color={cor.laranja} size="large" /></View>;
}

export function Linha({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>{children}</View>;
}

const s = StyleSheet.create({
  h1: { color: cor.texto, fontSize: 24, fontWeight: "800" },
  suave: { color: cor.suave, fontSize: 14, marginTop: 2 },
  cartao: { backgroundColor: cor.card, borderRadius: raio.lg, borderWidth: 1, borderColor: cor.borda, padding: 16, gap: 10 },
  botao: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, paddingHorizontal: 18, borderRadius: raio.md, borderWidth: 1 },
  campo: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: cor.card, borderWidth: 1, borderColor: cor.borda, borderRadius: raio.md, paddingHorizontal: 14 },
});
