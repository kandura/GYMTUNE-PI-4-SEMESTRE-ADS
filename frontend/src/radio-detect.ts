import { api } from "./api.js";
import type { Radio } from "./types.js";

/** Capacidades do aparelho (RNF06: Safari/iOS não tem Web Bluetooth → Wi-Fi ou QR Code). */
export function capabilities(): { bluetooth: boolean; wifi: boolean } {
  return { bluetooth: "bluetooth" in navigator, wifi: navigator.onLine };
}

/**
 * Comprova a conexão com o ponto de rádio e devolve o identificador técnico
 * (UUID do beacon / SSID) que o backend valida contra o cadastro (RN01).
 *
 * Nesta versão o identificador vem do simulador de rádio do backend (modo demonstração).
 * Para hardware real, troque o corpo desta função por:
 *   - Bluetooth: navigator.bluetooth.requestDevice({ filters: [{ services: [UUID] }] })
 *   - Wi-Fi: checar o gateway/SSID da academia via endpoint local da unidade
 * Nada além desta função precisa mudar (RNF09).
 */
export async function proveConnection(radio: Radio): Promise<string> {
  const r = await api<{ identificador: string }>(`/demo/identificador/${radio.id}`);
  return r.identificador;
}
