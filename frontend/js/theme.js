const KEY = "gt-theme";
export function getTheme() {
    return localStorage.getItem(KEY) === "light" ? "light" : "dark";
}
export function applyTheme(t) {
    document.documentElement.dataset.theme = t;
}
export function setTheme(t) {
    localStorage.setItem(KEY, t);
    applyTheme(t);
}
