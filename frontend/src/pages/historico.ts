import { api } from "../api.js";
import { icon } from "../icons.js";
import { mountShell, pageHead } from "../layout.js";
import type { Historico } from "../types.js";
import { esc, toast, when } from "../ui.js";

const { main } = await mountShell("historico");
main.innerHTML = pageHead("Histórico", "Aqui você vê todos os seus pontos e treinos, tudo anotadinho.") + `<div class="grid-2"><section class="card" id="pts"></section><section class="card" id="ses"></section></div>`;
try {
  const h = await api<Historico>("/historico");
  const name = { musica: "Música", checkin: "Check-in", bonus: "Bônus" } as Record<string, string>;
  document.getElementById("pts")!.innerHTML = `<h2 class="display h20" style="margin-bottom:10px">Seus pontos</h2><div class="act">${h.pontos.map((p) => `<div class="between"><span class="act-l">${icon(p.origem === "musica" ? "eq" : "pin", p.origem === "musica" ? "accent" : "success")}<span>${name[p.origem] ?? p.origem}${p.minutos ? ` · ${p.minutos} min` : ""}<small class="muted"> · ${esc(when(p.quando))}</small></span></span><b class="${p.qtd > 0 ? "success" : ""}">+${p.qtd} pts</b></div>`).join("")}</div>`;
  const st = { finalizada: ["ok", "Finalizada"], descartada: ["off", "Cancelado"] } as Record<string, [string, string]>;
  document.getElementById("ses")!.innerHTML = `<h2 class="display h20" style="margin-bottom:10px">Seus treinos</h2><div class="act">${h.sessoes.map((s) => `<div class="between"><span>${esc(when(s.inicio))}<small class="muted"> · ${s.minutos} min</small></span><span class="act-l"><b class="muted small">+${s.pontos} pts</b><span class="pill ${st[s.status]?.[0] ?? "off"}">${st[s.status]?.[1] ?? s.status}</span></span></div>`).join("")}</div>`;
} catch (e) { toast((e as Error).message, "err"); }
