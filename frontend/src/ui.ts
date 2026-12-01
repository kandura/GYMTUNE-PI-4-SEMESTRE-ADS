export function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T => {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`Elemento não encontrado: ${sel}`);
  return el;
};
export const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T[] => Array.from(root.querySelectorAll<T>(sel));

export function avatar(iniciais: string, cor: string, size = "", accentText = false): string {
  const light = cor.toLowerCase() === "#ff5a36" || accentText;
  return `<span class="avatar ${size}${light ? " on-accent" : ""}" style="background:${esc(cor)}">${esc(iniciais.slice(0, 1))}</span>`;
}
export function avatarStack(list: { iniciais: string; cor: string }[], size = "s32"): string {
  return `<span class="avatars">${list.map((m) => avatar(m.iniciais, m.cor, size)).join("")}</span>`;
}

export function fmtInt(n: number): string { return n.toLocaleString("pt-BR"); }
export function mmss(seg: number): string {
  const m = Math.floor(seg / 60), s = Math.floor(seg % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function toast(msg: string, kind: "ok" | "err" | "" = ""): void {
  let host = document.querySelector<HTMLElement>(".toast-host");
  if (!host) { host = document.createElement("div"); host.className = "toast-host"; host.setAttribute("role", "status"); document.body.appendChild(host); }
  const t = document.createElement("div");
  t.className = `toast ${kind}`; t.textContent = msg;
  host.appendChild(t);
  setTimeout(() => t.remove(), 3600);
}

/** Pede um texto ao usuário num <dialog> (substitui window.prompt). */
export function askText(title: string, help: string, placeholder: string, okLabel = "Confirmar"): Promise<string | null> {
  return new Promise((resolve) => {
    const dlg = document.createElement("dialog");
    dlg.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3><p class="muted" style="font-size:14px;margin-bottom:16px">${esc(help)}</p>
      <div class="input"><input name="v" placeholder="${esc(placeholder)}" autocomplete="off" autofocus /></div>
      <div class="row"><button class="btn sm" value="cancel" type="submit" formnovalidate>Cancelar</button><button class="btn sm primary" value="ok" type="submit">${esc(okLabel)}</button></div></form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener("close", () => {
      const v = (dlg.querySelector("input") as HTMLInputElement).value.trim();
      resolve(dlg.returnValue === "ok" && v ? v : null);
      dlg.remove();
    });
    dlg.showModal();
  });
}

export function when(iso: string): string {
  const d = new Date(iso.replace(" ", "T"));
  const hoje = new Date();
  const mesmo = d.toDateString() === hoje.toDateString();
  const ontem = new Date(hoje.getTime() - 864e5).toDateString() === d.toDateString();
  const hm = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return mesmo ? `hoje, ${hm}` : ontem ? `ontem, ${hm}` : `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}, ${hm}`;
}
