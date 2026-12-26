/**
 * @fileOverview Aperçu des applications sur l'ordinateur, pendant le développement.
 *
 * Un Chrome invisible charge le vrai site avec le code injecté, comme la vue web de l'application ; son image est
 * affichée dans un cadre de téléphone, avec une simulation des widgets, des notifications et de l'écran verrouillé.
 * Le code de `src/` et `mobile/web/` est reconstruit et rechargé à chaque enregistrement.
 *
 * Usage : node mobile/apercu/serveur.cjs [--port 4600] [--sans-ouvrir]
 *
 * Tout reste sur cet ordinateur : le serveur n'écoute que 127.0.0.1, Chrome est piloté par un tuyau (aucun port de
 * débogage) et la connexion au site vit dans un contexte privé, en mémoire : rien n'est écrit sur le disque.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { spawn, execFile } = require("node:child_process");
const { parseArgs } = require("node:util");

const { values: options } = parseArgs({ options: { port: { type: "string", default: "4600" }, "sans-ouvrir": { type: "boolean", default: false } } });
const PORT = Number(options.port);
const racine = path.resolve(__dirname, "../..");
const pages = path.join(__dirname, "page");
const SITE = "https://www.ecoledirecte.com/";

const AGENTS = {
  ios: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  android: "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36",
};

/* ── Chrome, piloté par un tuyau ── */

function trouverChrome() {
  const candidats = [
    process.env.CHROME,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Google/Chrome/Application/chrome.exe"),
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium",
  ];
  const trouve = candidats.find((c) => c && fs.existsSync(c));
  if (!trouve) throw new Error("Chrome introuvable : indique son chemin dans la variable CHROME.");
  return trouve;
}

let profil = null;
let chrome = null;

let dernierNumero = 0;
const attentes = new Map();
const ecoutes = new Map();
let tampon = "";

function recevoir(morceau) {
  tampon += morceau;
  for (let fin = tampon.indexOf("\0"); fin >= 0; fin = tampon.indexOf("\0")) {
    const message = JSON.parse(tampon.slice(0, fin));
    tampon = tampon.slice(fin + 1);
    if (message.id) {
      const attente = attentes.get(message.id);
      attentes.delete(message.id);
      if (message.error) attente?.refuser(new Error(message.error.message));
      else attente?.accepter(message.result);
    } else ecoutes.get(message.method)?.(message.params);
  }
}

function lancerChrome() {
  const programme = trouverChrome();
  // Un dossier par port : après un arrêt brutal, le suivant le vide au lieu d'en ajouter un.
  profil = path.join(os.tmpdir(), `cd-apercu-${PORT}`);
  fs.rmSync(profil, { recursive: true, force: true });
  fs.mkdirSync(profil);
  chrome = spawn(programme, [
    "--headless=new", "--remote-debugging-pipe", `--user-data-dir=${profil}`,
    "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--hide-scrollbars", "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  chrome.stdio[4].setEncoding("utf8");
  chrome.stdio[4].on("data", recevoir);
  chrome.on("exit", () => quitter(1));
}

let session;
const envoyer = (method, params = {}, sessionId = session) => new Promise((accepter, refuser) => {
  attentes.set(++dernierNumero, { accepter, refuser });
  chrome.stdio[3].write(`${JSON.stringify({ id: dernierNumero, method, params, sessionId })}\0`);
});

/* ── La page du téléphone ── */

const etat = { plateforme: "ios", largeur: 393, hauteur: 759, echelle: 2, demo: false, original: false, sombre: false, decalage: null, erreur: "" };
let scriptInjecte = null;
let derniereImage = null;
let dernierAgenda = null;
let dernierTheme = null;
let question = null; // un « confirmer ? » du site qui attend sa réponse

function construire() {
  const sortie = path.join(profil, "customdirecte.js");
  const args = [path.join(racine, "mobile/outils/construire-web.cjs"), ...(etat.demo ? ["--demo"] : []), "--vers", sortie];
  return new Promise((accepter, refuser) => execFile(process.execPath, args, (erreur, _, message) => {
    if (erreur) return refuser(new Error(message || erreur.message));
    accepter(fs.readFileSync(sortie, "utf8"));
  }));
}

/** Exécutée dans la page : le site croit qu'on est `decalage` millisecondes plus tard (ou plus tôt), et l'heure avance. */
function simulerDate(decalage) {
  const Vraie = Date;
  const Simulee = function Date(...args) {
    if (!new.target) return new Vraie(Vraie.now() + decalage).toString();
    return Reflect.construct(Vraie, args.length ? args : [Vraie.now() + decalage], new.target);
  };
  Simulee.prototype = Vraie.prototype;
  Object.assign(Simulee, { parse: Vraie.parse, UTC: Vraie.UTC, now: () => Vraie.now() + decalage });
  window.Date = Simulee;
}

// Un rechargement du code et une commande peuvent arriver ensemble : chacun attend son tour, sinon un ancien
// code resterait injecté devant le nouveau, qui ne ferait alors rien.
let tour = Promise.resolve();
const injecter = () => (tour = tour.catch(() => {}).then(poserCode));

/** Ce que l'application fait avant le code injecté : sa configuration et le pont `cdNatif`. */
async function poserCode() {
  // Site original : rien de l'application, seulement la date simulée.
  const bundle = etat.original ? "" : await construire();
  if (scriptInjecte) await envoyer("Page.removeScriptToEvaluateOnNewDocument", { identifier: scriptInjecte });
  const application = etat.original ? "" : `window.__CD_APPLI = ${JSON.stringify({ plateforme: etat.plateforme })};
window.cdNatif = { postMessage: (message) => window.cdApercu(message) };`;
  const pont = `if (location.hostname === "www.ecoledirecte.com") {
${application}
${etat.decalage === null ? "" : `(${simulerDate})(${etat.decalage});`}
}`;
  ({ identifier: scriptInjecte } = await envoyer("Page.addScriptToEvaluateOnNewDocument", { source: `${pont}\n${bundle}` }));
}

async function regler() {
  const { largeur, hauteur, echelle, plateforme, sombre } = etat;
  await envoyer("Emulation.setDeviceMetricsOverride", { width: largeur, height: hauteur, deviceScaleFactor: echelle, mobile: true });
  await envoyer("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await envoyer("Emulation.setUserAgentOverride", { userAgent: AGENTS[plateforme], acceptLanguage: "fr-FR", platform: plateforme === "ios" ? "iPhone" : "Linux armv8l" });
  await envoyer("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: sombre ? "dark" : "light" }] });
  await envoyer("Page.stopScreencast");
  derniereImage = null;
  await envoyer("Page.startScreencast", { format: "jpeg", quality: 85, maxWidth: largeur * echelle, maxHeight: hauteur * echelle });
}

async function demarrer() {
  lancerChrome();
  // Contexte privé : témoins et stockage du site restent en mémoire.
  const { browserContextId } = await envoyer("Target.createBrowserContext", {}, undefined);
  const { targetId } = await envoyer("Target.createTarget", { url: "about:blank", browserContextId }, undefined);
  ({ sessionId: session } = await envoyer("Target.attachToTarget", { targetId, flatten: true }, undefined));
  ecoutes.set("Page.screencastFrame", ({ data, sessionId }) => {
    derniereImage = data;
    diffuser("image", data);
    envoyer("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  ecoutes.set("Runtime.bindingCalled", ({ name, payload }) => {
    if (name !== "cdApercu") return;
    let message;
    try { message = JSON.parse(payload); } catch { return; }
    // La copie de session reste dans Chrome : elle n'est ni gardée ni transmise à la page d'aperçu.
    if (message.type === "session" || message.type === "acces") return;
    if (message.type === "agenda") dernierAgenda = message;
    if (message.type === "theme") dernierTheme = message;
    if (message.type === "deconnexion") dernierAgenda = null;
    if (["agenda", "theme", "deconnexion", "reglages"].includes(message.type)) diffuser("pont", message);
    else diffuser("pont", { type: message.type });
  });
  // Une boîte de dialogue non traitée fige la page : plus d'image, plus de saisie.
  ecoutes.set("Page.javascriptDialogOpening", ({ type, message }) => {
    if (type === "confirm") return diffuser("confirmer", (question = message));
    envoyer("Page.handleJavaScriptDialog", { accept: type !== "prompt" }).catch(() => {});
    if (type === "alert") diffuser("alerte", message);
  });
  // Les erreurs de la page vont dans la console de l'aperçu : sans elles, une panne du code injecté ne se voit pas.
  ecoutes.set("Runtime.exceptionThrown", ({ exceptionDetails: e }) => {
    console.error("Page :", String(e.exception?.description ?? e.text).slice(0, 400));
  });
  ecoutes.set("Runtime.consoleAPICalled", ({ type, args }) => {
    if (type !== "error" || args[0]?.value !== "[CustomDirecte]") return;
    console.error("CustomDirecte :", args.slice(1).map((a) => a.description ?? a.value).join(" ").slice(0, 400));
  });
  ecoutes.set("Page.loadEventFired", verifierCode);
  await envoyer("Page.enable");
  await envoyer("Runtime.enable");
  await envoyer("Runtime.addBinding", { name: "cdApercu" });
  await injecter();
  await regler();
  await envoyer("Page.navigate", { url: SITE });
}

const ABSENT = "Le code de l'application ne s'est pas chargé : relance l'aperçu.";

/** Après chaque chargement du site : le dire si le code de l'application n'y est pas. */
async function verifierCode() {
  if (etat.original) return;
  const { result } = await envoyer("Runtime.evaluate", { expression: `location.hostname === "www.ecoledirecte.com" && !window.CD`, returnByValue: true }).catch(() => ({ result: {} }));
  const erreur = result.value ? ABSENT : etat.erreur === ABSENT ? "" : etat.erreur;
  if (erreur === etat.erreur) return;
  etat.erreur = erreur;
  if (erreur) console.error(erreur);
  diffuser("etat", etat);
}

/* ── Commandes et saisie venues de la page d'aperçu ── */

const TOUCHES = { Enter: 13, Backspace: 8, Tab: 9, Delete: 46, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Home: 36, End: 35 };

async function saisir(e) {
  const x = Number(e.x), y = Number(e.y);
  if (e.type === "touchStart" || e.type === "touchMove") await envoyer("Input.dispatchTouchEvent", { type: e.type, touchPoints: [{ x, y }] });
  else if (e.type === "touchEnd" || e.type === "touchCancel") await envoyer("Input.dispatchTouchEvent", { type: e.type, touchPoints: [] });
  else if (e.type === "molette") await envoyer("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: Number(e.dx), deltaY: Number(e.dy) });
  else if (e.type === "texte") await envoyer("Input.insertText", { text: String(e.texte) });
  else if (e.type === "touche" && TOUCHES[e.touche]) {
    const touche = { key: e.touche, code: e.touche, windowsVirtualKeyCode: TOUCHES[e.touche], modifiers: e.maj ? 8 : 0 };
    await envoyer("Input.dispatchKeyEvent", { type: "keyDown", ...touche, ...(e.touche === "Enter" ? { text: "\r" } : {}) });
    await envoyer("Input.dispatchKeyEvent", { type: "keyUp", ...touche });
  }
}

const borne = (n, min, max) => Math.min(max, Math.max(min, Math.round(Number(n)) || min));

async function commander(c) {
  if (c.action === "appareil") {
    const plateforme = c.plateforme === "android" ? "android" : "ios";
    const change = plateforme !== etat.plateforme;
    Object.assign(etat, { plateforme, largeur: borne(c.largeur, 280, 600), hauteur: borne(c.hauteur, 400, 1200) });
    if (change) await injecter();
    await regler();
    if (change) await envoyer("Page.reload");
  } else if (c.action === "demo") {
    etat.demo = Boolean(c.actif);
    await injecter();
    await envoyer("Page.reload");
  } else if (c.action === "original") {
    etat.original = Boolean(c.actif);
    // Les couleurs de barre venaient de l'application.
    if (etat.original) diffuser("pont", (dernierTheme = { type: "theme" }));
    await injecter();
    await envoyer("Page.reload");
  } else if (c.action === "moment") {
    etat.decalage = Number.isFinite(c.quand) ? c.quand - Date.now() : null;
    await injecter();
    await envoyer("Page.reload");
  } else if (c.action === "theme") {
    etat.sombre = Boolean(c.sombre);
    await regler();
  } else if (c.action === "confirmer") {
    if (question === null) return;
    question = null;
    await envoyer("Page.handleJavaScriptDialog", { accept: Boolean(c.accepter) });
  }
  else if (c.action === "recharger") await envoyer("Page.reload");
  else if (c.action === "accueil") await envoyer("Page.navigate", { url: SITE });
  else if (c.action === "retour") await envoyer("Runtime.evaluate", { expression: "window.CDAppli?.retour?.()" });
  diffuser("etat", etat);
}

/* ── Serveur local ── */

const clients = new Set();
// Une page restée ouverte envoie ses réglages avant que Chrome soit prêt : ils attendent.
let signalerPret;
const pret = new Promise((ok) => { signalerPret = ok; });
const diffuser = (type, donnees) => clients.forEach((r) => r.write(`event: ${type}\ndata: ${JSON.stringify(donnees)}\n\n`));

const FICHIERS = {
  "/": [path.join(pages, "index.html"), "text/html"],
  "/apercu.css": [path.join(pages, "apercu.css"), "text/css"],
  "/apercu.js": [path.join(pages, "apercu.js"), "text/javascript"],
  "/natif.js": [path.join(pages, "natif.js"), "text/javascript"],
  // Les données fictives de l'extension, pour les widgets quand personne n'est connecté.
  "/donnees.js": [path.join(racine, "src/demo/donnees.js"), "text/javascript"],
};

// Un autre site ouvert dans le navigateur ne doit pouvoir ni lire l'écran ni taper à ta place.
const HOTES = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
const autorise = (requete) => HOTES.includes(requete.headers.host)
  && (!requete.headers.origin || HOTES.includes(requete.headers.origin.replace(/^http:\/\//, "")));

const serveur = http.createServer((requete, reponse) => {
  if (!autorise(requete)) return reponse.writeHead(403).end();
  const chemin = requete.url.split("?")[0];
  if (chemin === "/flux") {
    reponse.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
    clients.add(reponse);
    requete.on("close", () => clients.delete(reponse));
    const dire = (type, donnees) => reponse.write(`event: ${type}\ndata: ${JSON.stringify(donnees)}\n\n`);
    dire("etat", etat);
    if (derniereImage) dire("image", derniereImage);
    if (dernierTheme) dire("pont", dernierTheme);
    if (dernierAgenda) dire("pont", dernierAgenda);
    if (question !== null) dire("confirmer", question);
    return;
  }
  if (requete.method === "POST" && (chemin === "/entree" || chemin === "/commande")) {
    let corps = "";
    requete.on("data", (m) => { corps += m; if (corps.length > 10_000) requete.destroy(); });
    requete.on("end", async () => {
      try {
        await pret;
        await (chemin === "/entree" ? saisir : commander)(JSON.parse(corps));
        reponse.writeHead(204).end();
      } catch (erreur) {
        reponse.writeHead(500).end(erreur.message);
      }
    });
    return;
  }
  const fichier = requete.method === "GET" && FICHIERS[chemin];
  if (!fichier) return reponse.writeHead(404).end();
  fs.readFile(fichier[0], (erreur, contenu) => {
    if (erreur) return reponse.writeHead(404).end();
    reponse.writeHead(200, { "content-type": `${fichier[1]}; charset=utf-8`, "cache-control": "no-store" }).end(contenu);
  });
});

/* ── Rechargement à chaque enregistrement ── */

let attenteCode = null;
let attentePage = null;

function surveiller() {
  const relancer = () => {
    clearTimeout(attenteCode);
    if (etat.original) return;
    attenteCode = setTimeout(async () => {
      try {
        await injecter();
        await envoyer("Page.reload");
        etat.erreur = "";
        console.log("Code rechargé");
      } catch (erreur) {
        etat.erreur = erreur.message;
        console.error(erreur.message);
      }
      diffuser("etat", etat);
    }, 500);
  };
  for (const dossier of ["src", "mobile/web"]) {
    fs.watch(path.join(racine, dossier), { recursive: true }, (_, nom) => {
      // Le bundle d'essai est écrit dans mobile/web/dist.
      if (!String(nom).replace(/\\/g, "/").startsWith("dist")) relancer();
    });
  }
  // Ce fichier-ci ne se recharge pas tout seul : la page le dit.
  fs.watch(__filename, () => {
    etat.erreur = "L'aperçu a changé : relance-le.";
    diffuser("etat", etat);
  });
  fs.watch(pages, () => {
    clearTimeout(attentePage);
    attentePage = setTimeout(() => diffuser("recharger", true), 300);
  });
}

/* ── Démarrage et arrêt ── */

let ferme = false;
function quitter(code = 0) {
  if (ferme) return;
  ferme = true;
  chrome?.kill();
  // Chrome libère son profil un instant après sa fin.
  setTimeout(() => {
    try { if (profil) fs.rmSync(profil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* resté ouvert */ }
    process.exit(code);
  }, 500);
}
["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"].forEach((s) => process.on(s, () => quitter()));

serveur.on("error", (erreur) => {
  console.error(erreur.code === "EADDRINUSE" ? `Le port ${PORT} est déjà pris : l'aperçu tourne peut-être déjà.` : erreur.message);
  quitter(1);
});

serveur.listen(PORT, "127.0.0.1", async () => {
  try {
    await demarrer();
    signalerPret();
    surveiller();
  } catch (erreur) {
    console.error(erreur.message);
    return quitter(1);
  }
  const adresse = `http://127.0.0.1:${PORT}/`;
  console.log(`Aperçu : ${adresse}  (Ctrl+C pour arrêter)`);
  if (!options["sans-ouvrir"]) {
    const [commande, args] = process.platform === "win32" ? ["cmd", ["/c", "start", "", adresse]]
      : [process.platform === "darwin" ? "open" : "xdg-open", [adresse]];
    spawn(commande, args, { stdio: "ignore", detached: true }).unref();
  }
});
