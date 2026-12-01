export const fmtInt = (n: number): string => n.toLocaleString("pt-BR");

export function mmss(seg: number): string {
  const m = Math.floor(seg / 60), s = Math.floor(seg % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function quando(iso: string): string {
  const d = new Date(iso.replace(" ", "T"));
  if (isNaN(d.getTime())) return iso;
  const hoje = new Date();
  const hm = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === hoje.toDateString()) return `hoje, ${hm}`;
  if (new Date(hoje.getTime() - 864e5).toDateString() === d.toDateString()) return `ontem, ${hm}`;
  return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}, ${hm}`;
}

export const maiuscula = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function mascaraCpf(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}
