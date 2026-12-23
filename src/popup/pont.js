/**
 * @fileOverview Interrupteurs généraux, partagés entre la page et le menu de l'icône.
 * Ce script voit la mémoire du site mais pas ses fonctions : pour agir, il recharge la page ou envoie un évènement.
 */

const CLE_ACTIF = "customdirecte.actif";
const CLE_DEMO = "customdirecte.demo";

/** Les données fictives n'existent que dans la version de développement. */
const DEMO_DISPONIBLE = chrome.runtime.getManifest().content_scripts.some((s) => s.js?.includes("demo/demo.js"));

const lireInterrupteurs = () => ({
  actif: localStorage.getItem(CLE_ACTIF) !== "0",
  demo: DEMO_DISPONIBLE && localStorage.getItem(CLE_DEMO) === "1",
  demoDisponible: DEMO_DISPONIBLE,
  // Fonctions en pause parce que le site a changé : voir noyau/etat.js.
  problemes: JSON.parse(document.documentElement.dataset.cdEtat ?? "{}").problemes ?? [],
  // Pour que le menu de l'icône suive le thème de la page.
  couleur: getComputedStyle(document.documentElement).getPropertyValue("--ed-primary").trim(),
  sombre: document.documentElement.dataset.darkreaderScheme === "dark",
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

chrome.runtime.onMessage.addListener((message, _, repondre) => {
  if (message?.type === "lire") repondre(lireInterrupteurs());
  else if (message?.type === "changer") { repondre(true); changerInterrupteur(message.nom, message.valeur); }
  else if (message?.type === "reglages") { repondre(true); document.dispatchEvent(new CustomEvent("customdirecte:reglages")); }
});
