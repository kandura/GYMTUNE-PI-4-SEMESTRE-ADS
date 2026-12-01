import { session } from "../api.js";
import { applyTheme, getTheme } from "../theme.js";

applyTheme(getTheme());
if (session.token) {
  document.querySelectorAll<HTMLAnchorElement>("[data-guest]").forEach((a) => { a.href = "home.html"; });
  const enter = document.querySelector<HTMLAnchorElement>("#nav-login");
  const signup = document.querySelector<HTMLAnchorElement>("#nav-signup");
  if (enter) enter.textContent = "Ir para o app";
  signup?.remove();
}
