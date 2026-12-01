import { session } from "../api.js";
import { applyTheme, getTheme } from "../theme.js";
applyTheme(getTheme());
if (session.token) {
    document.querySelectorAll("[data-guest]").forEach((a) => { a.href = "home.html"; });
    const enter = document.querySelector("#nav-login");
    const signup = document.querySelector("#nav-signup");
    if (enter)
        enter.textContent = "Ir para o app";
    signup?.remove();
}
