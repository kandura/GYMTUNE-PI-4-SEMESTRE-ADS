export type Theme = "dark" | "light";
const KEY = "gt-theme";

export function getTheme(): Theme {
  return localStorage.getItem(KEY) === "light" ? "light" : "dark";
}
export function applyTheme(t: Theme): void {
  document.documentElement.dataset.theme = t;
}
export function setTheme(t: Theme): void {
  localStorage.setItem(KEY, t);
  applyTheme(t);
}
