"use strict";
// Script clássico (sem import/export) carregado no <head> para evitar o "flash" de tema.
document.documentElement.dataset.theme = localStorage.getItem("gt-theme") === "light" ? "light" : "dark";
