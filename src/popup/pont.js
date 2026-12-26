/**
 * @fileOverview Interrupteurs généraux, partagés entre la page et le menu de l'icône.
 * Ce script voit la mémoire du site mais pas ses fonctions : pour agir, il recharge la page ou envoie un évènement.
 */

const CLE_ACTIF = "customdirecte.actif";
const CLE_DEMO = "customdirecte.demo";
const CLE_DATE = "customdirecte.demo.date"; // décalage en millisecondes, lu par demo/date.js

/** Les données fictives n'existent que dans la version de développement. */
const DEMO_DISPONIBLE = chrome.runtime.getManifest().content_scripts.some((s) => s.js?.some((f) => f.endsWith("demo/demo.js"))); // Firefox rend des adresses complètes

const lireInterrupteurs = () => ({
  actif: localStorage.getItem(CLE_ACTIF) !== "0",
  demo: DEMO_DISPONIBLE && localStorage.getItem(CLE_DEMO) === "1",
  demoDisponible: DEMO_DISPONIBLE,
  decalage: DEMO_DISPONIBLE ? Number(localStorage.getItem(CLE_DATE)) || 0 : 0,
  // Fonctions en pause parce que le site a changé : voir noyau/etat.js.
  problemes: JSON.parse(document.documentElement.dataset.cdEtat ?? "{}").problemes ?? [],
  // Pour que le menu de l'icône suive le thème de la page.
  couleur: getComputedStyle(document.documentElement).getPropertyValue("--ed-primary").trim(),
  sombre: "cdSombre" in document.documentElement.dataset,
});

/** @param {"actif"|"demo"} nom */
function changerInterrupteur(nom, valeur) {
  if (nom === "actif") {
    if (valeur) localStorage.removeItem(CLE_ACTIF);
    else localStorage.setItem(CLE_ACTIF, "0");
  } else if (valeur) {
    localStorage.setItem(CLE_DEMO, "1");
  } else {
    localStorage.removeItem(CLE_DEMO);
    localStorage.removeItem("customdirecte.demo.faits");
  }
  location.reload();
}

/** @param {number|null} quand - Moment à simuler, ou null pour revenir à la vraie date. */
function simulerDate(quand) {
  if (quand === null) localStorage.removeItem(CLE_DATE);
  else localStorage.setItem(CLE_DATE, String(quand - Date.now()));
  location.reload();
}

chrome.runtime.onMessage.addListener((message, _, repondre) => {
  if (message?.type === "lire") repondre(lireInterrupteurs());
  else if (message?.type === "changer") { repondre(true); changerInterrupteur(message.nom, message.valeur); }
  else if (message?.type === "moment" && DEMO_DISPONIBLE) { repondre(true); simulerDate(message.quand); }
  else if (message?.type === "reglages") { repondre(true); document.dispatchEvent(new CustomEvent("customdirecte:reglages")); }
});
