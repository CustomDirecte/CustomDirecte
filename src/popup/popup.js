/** @fileOverview Menu de l'icône : allumer ou couper l'extension, ouvrir les réglages ou EcoleDirecte. */

const SITE = "https://www.ecoledirecte.com/";
const $ = (s) => document.querySelector(s);
const manifeste = chrome.runtime.getManifest();
// Firefox n'a pas de `version_name` : 40.1.0 s'affiche 4.1.0.
const versionAffichee = manifeste.version_name ?? manifeste.version.replace(/^\d+/, (n) => n / 10);
const FIREFOX = location.protocol === "moz-extension:";
const ACCES = { origins: ["*://*.ecoledirecte.com/*"] };

/** L'onglet affiché s'il est sur EcoleDirecte, sinon un autre qui y est. Demander à chaque onglet évite une permission. */
async function trouverSite() {
  const onglets = await chrome.tabs.query({});
  const { id: fenetre } = await chrome.windows.getCurrent();
  const reponses = await Promise.all(onglets.map(async (onglet) => {
    const etat = await chrome.tabs.sendMessage(onglet.id, { type: "lire" }).catch(() => null);
    return etat && { onglet, etat, affiche: onglet.active && onglet.windowId === fenetre };
  }));
  const trouves = reponses.filter(Boolean);
  return trouves.find((r) => r.affiche) ?? trouves[0] ?? null;
}

function montrerPrincipal(texte, action) {
  const bouton = $("#principal");
  bouton.textContent = texte;
  bouton.hidden = false;
  bouton.addEventListener("click", async () => { await action(); close(); });
}

async function demarrer() {
  $("#version").textContent = `Version ${versionAffichee}`;
  const site = await trouverSite();
  if (!site && FIREFOX && !(await chrome.permissions.contains(ACCES))) {
    // Firefox permet de retirer l'accès au site. Sans lui, rien ne se charge.
    $("#message").textContent = "Firefox ne laisse pas CustomDirecte agir sur EcoleDirecte.";
    $("#message").hidden = false;
    montrerPrincipal("Autoriser sur EcoleDirecte", async () => {
      if (!(await chrome.permissions.request(ACCES))) return;
      const onglets = await chrome.tabs.query({ url: ACCES.origins });
      if (onglets.length) await Promise.all(onglets.map((o) => chrome.tabs.reload(o.id)));
      else await chrome.tabs.create({ url: SITE });
    });
    return;
  }
  if (!site) {
    $("#message").textContent = "EcoleDirecte n'est pas ouvert.";
    $("#message").hidden = false;
    montrerPrincipal("Ouvrir EcoleDirecte", () => chrome.tabs.create({ url: SITE }));
    return;
  }
  const { onglet, etat, affiche } = site;
  const envoyer = (message) => chrome.tabs.sendMessage(onglet.id, message);
  const afficherSite = async () => {
    if (affiche) return;
    await chrome.tabs.update(onglet.id, { active: true });
    await chrome.windows.update(onglet.windowId, { focused: true });
  };

  if (CSS.supports("color", etat.couleur)) document.documentElement.style.setProperty("--base", etat.couleur);
  document.documentElement.dataset.mode = etat.sombre ? "sombre" : "clair";
  $("#actif").hidden = false;
  $("#demo").hidden = !etat.demoDisponible;
  if (etat.demoDisponible) preparerDate(etat, envoyer);
  for (const saisie of document.querySelectorAll("input[role=switch]")) {
    saisie.checked = etat[saisie.name];
    saisie.addEventListener("change", async () => {
      await envoyer({ type: "changer", nom: saisie.name, valeur: saisie.checked });
      close();
    });
  }
  if (etat.problemes.length) {
    $("#message").textContent = `En pause, car EcoleDirecte a changé : ${etat.problemes.join(", ")}. Le reste marche normalement.`;
    $("#message").hidden = false;
  }
  if (etat.actif) montrerPrincipal("Ouvrir les réglages", async () => { await afficherSite(); await envoyer({ type: "reglages" }); });
  else if (!affiche) montrerPrincipal("Aller sur EcoleDirecte", afficherSite);
  await preparerDev(envoyer, afficherSite);
}

/** Date simulée. La page se recharge à chaque choix, le menu reste ouvert pour en essayer d'autres. */
function preparerDate({ decalage }, envoyer) {
  const cadre = $("#date");
  const jour = $("#jour");
  const heure = $("#heure");
  const deux = (n) => String(n).padStart(2, "0");
  const montrerHeure = () => { $("#heure-texte").value = `${Math.floor(heure.value / 60)} h ${deux(heure.value % 60)}`; };
  const activer = (oui) => { cadre.dataset.actif = oui; $("#aujourdhui").hidden = !oui; };
  const montrer = (date, minutes) => {
    jour.value = `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
    heure.value = minutes;
    montrerHeure();
  };
  const choisi = new Date(Date.now() + decalage);
  // Sans date choisie, 10 h : un moment où il y a cours.
  montrer(choisi, decalage ? choisi.getHours() * 60 + choisi.getMinutes() : 600);
  activer(Boolean(decalage));

  const appliquer = async () => {
    // Pendant qu'on tape l'année, la date est hors limites : on attend qu'elle soit complète.
    if (!jour.value || !jour.validity.valid) return;
    const [annee, mois, numero] = jour.value.split("-").map(Number);
    await envoyer({ type: "moment", quand: new Date(annee, mois - 1, numero, 0, Number(heure.value)).getTime() });
    activer(true);
  };
  jour.addEventListener("change", appliquer);
  heure.addEventListener("input", montrerHeure);
  heure.addEventListener("change", appliquer); // au lâcher du curseur seulement
  $("#aujourdhui").addEventListener("click", async () => {
    await envoyer({ type: "moment", quand: null });
    montrer(new Date(), 600);
    activer(false);
  });
  cadre.hidden = false;
}

/** Outils de développement : absents de la version publique, où personne ne répond à « dev-etat ». */
async function preparerDev(envoyer, afficherSite) {
  const lignes = await envoyer({ type: "dev-etat" }).catch(() => null);
  if (!lignes) return;
  $("#dev").hidden = false;
  $("#dev ul").replaceChildren(...lignes.map((texte) => Object.assign(document.createElement("li"), { textContent: texte })));
  // Un problème ne doit pas rester caché.
  $("#dev").open = lignes.some((l) => l.startsWith("⚠"));
  $("#recharger").addEventListener("click", async () => {
    await envoyer({ type: "dev-recharger" });
    chrome.runtime.reload(); // relit les fichiers, comme ↻ dans la page des extensions
  });
  $("#bienvenue").hidden = false;
  $("#bienvenue").addEventListener("click", async () => { await afficherSite(); await envoyer({ type: "dev-bienvenue" }); close(); });
  $("#structure").addEventListener("click", async ({ target }) => {
    await navigator.clipboard.writeText(await envoyer({ type: "dev-structure" }));
    target.textContent = "Copié";
  });
}

demarrer();
