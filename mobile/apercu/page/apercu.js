/**
 * @fileOverview La page d'aperçu : choix du téléphone, cadre, barre d'état, image du site et saisie.
 */

(() => {
  // Tailles en points (iOS) ou dp (Android). `haut` et `bas` : ce que le système réserve.
  const MODELES = {
    "iPhone 16": { plateforme: "ios", largeur: 393, hauteur: 852, haut: 59, bas: 34, coins: 55, encoche: "ilot" },
    "iPhone 16 Pro Max": { plateforme: "ios", largeur: 440, hauteur: 956, haut: 62, bas: 34, coins: 62, encoche: "ilot" },
    "iPhone 13 mini": { plateforme: "ios", largeur: 375, hauteur: 812, haut: 50, bas: 34, coins: 44, encoche: "encoche" },
    "iPhone SE": { plateforme: "ios", largeur: 375, hauteur: 667, haut: 20, bas: 0, coins: 2, encoche: "bouton" },
    "Pixel 8": { plateforme: "android", largeur: 412, hauteur: 915, haut: 40, bas: 24, coins: 42, encoche: "trou" },
    "Galaxy S24": { plateforme: "android", largeur: 360, hauteur: 780, haut: 34, bas: 24, coins: 34, encoche: "trou" },
    "Petit Android": { plateforme: "android", largeur: 360, hauteur: 640, haut: 24, bas: 48, coins: 6, encoche: "" },
  };

  const $ = (id) => document.getElementById(id);
  const { el } = NATIF;
  const memoire = JSON.parse(localStorage.getItem("apercu") || "{}");
  const etat = {
    nom: MODELES[memoire.nom] ? memoire.nom : "iPhone 16",
    vue: memoire.vue || "app",
    sombre: Boolean(memoire.sombre),
    options: { apparence: "auto", couleur: "bordeaux", salle: true, prof: false, opacite: 100, ...memoire.options },
    reel: Boolean(memoire.reel),
    minutes: memoire.minutes ?? 9 * 60 + 20,
    jour: null,
    agenda: null,
    theme: null,
    demo: false,
    arrivees: [],
    ilotOuvert: false,
  };
  const modele = () => ({ nom: etat.nom, ...MODELES[etat.nom] });
  const garder = () => localStorage.setItem("apercu", JSON.stringify({ nom: etat.nom, vue: etat.vue, sombre: etat.sombre, options: etat.options, reel: etat.reel, minutes: etat.minutes }));

  const poster = (chemin, corps) => fetch(chemin, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps) })
    .catch(() => { $("erreur").textContent = "L'aperçu est arrêté : relance-le."; });

  /* ── Le moment et les données ── */

  const iso = (d) => CD.demoDonnees.versJour(d);
  /** Aujourd'hui, ou le prochain lundi si c'est le week-end : un jour avec des cours. */
  function jourParDefaut() {
    const d = new Date();
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return iso(d);
  }
  etat.jour = jourParDefaut();

  function maintenant() {
    if (etat.reel) return new Date();
    const d = new Date(`${etat.jour}T00:00:00`);
    d.setHours(Math.floor(etat.minutes / 60), etat.minutes % 60, new Date().getSeconds());
    return d;
  }

  let exemple = null;
  /** Données fictives autour du jour choisi, au format que la page envoie à l'application. */
  function eleveExemple(t) {
    const jour = iso(t);
    if (exemple?.jour === jour) return exemple.eleve;
    const plus = (n) => iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n));
    const cours = CD.demoDonnees.listerCours(jour, plus(14)).map((c) => ({
      id: String(c.id), debut: c.start_date, fin: c.end_date, titre: joli(c.matiere), salle: c.salle, prof: c.prof, annule: c.isAnnule, couleur: c.color,
    }));
    const devoirs = Object.entries(CD.demoDonnees.listerDevoirs(jour, {})).flatMap(([j, liste]) => liste.map((d) => ({
      id: String(d.idDevoir), jour: j, matiere: joli(d.matiere), interro: d.interrogation, fait: d.effectue,
    })));
    exemple = { jour, eleve: { id: "0", prenom: "Camille", cours, devoirs, notes: [] } };
    return exemple.eleve;
  }
  const NOMS = { FRANCAIS: "Français", MATHEMATIQUES: "Mathématiques", "HISTOIRE-GEOGRAPHIE": "Histoire-géographie", "ANGLAIS LV1": "Anglais LV1",
    "ESPAGNOL LV2": "Espagnol LV2", "PHYSIQUE-CHIMIE": "Physique-chimie", "SCIENCES ECONOMIQUES ET SOCIALES": "SES", "EDUCATION PHYSIQUE ET SPORTIVE": "EPS", "ENSEIGNEMENT MORAL ET CIVIQUE": "EMC" };
  const joli = (nom) => NOMS[nom] ?? nom;

  /** Le compte connecté dans l'aperçu s'il a des cours, sinon l'exemple. */
  function eleve(t) {
    const reel = etat.agenda?.eleves?.find((e) => e.cours?.length);
    $("source").textContent = reel ? "Widgets et suivi : le compte connecté" : "Widgets et suivi : exemple fictif";
    return reel ? { ...reel, devoirs: reel.devoirs ?? [] } : eleveExemple(t);
  }

  /* ── Dessin ── */

  function placer() {
    const m = modele();
    const tel = $("telephone");
    tel.className = `${m.plateforme} ${m.encoche}`;
    for (const [nom, valeur] of Object.entries({ largeur: m.largeur, hauteur: m.hauteur, haut: m.haut, bas: m.bas, coins: m.coins })) {
      tel.style.setProperty(`--${nom}`, `${valeur}px`);
    }
    document.body.classList.toggle("sur-android", m.plateforme === "android");
    ajuster();
  }

  let echelle = 1;
  function ajuster() {
    const m = modele();
    const scene = $("scene");
    const bouton = m.encoche === "bouton" ? 130 : 28;
    echelle = Math.min(1, (scene.clientHeight - 24) / (m.hauteur + bouton), (scene.clientWidth - 24) / (m.largeur + 28));
    $("telephone").style.zoom = echelle;
  }

  function couleurs() {
    const theme = etat.theme ?? {};
    const app = etat.vue === "app";
    const haut = app ? theme.haut || (etat.sombre ? "#17191e" : "#ffffff") : "transparent";
    const bas = app ? theme.bas || haut : "transparent";
    const ecran = $("ecran");
    ecran.style.setProperty("--fond-haut", haut);
    ecran.style.setProperty("--fond-bas", bas);
    ecran.classList.toggle("texte-clair", app ? Boolean(theme.sombre ?? etat.sombre) : etat.vue !== "accueil" || etat.sombre);
    ecran.classList.toggle("sombre", etat.sombre);
  }

  function barres(t, s) {
    const m = modele();
    const restant = s ? Math.ceil((NATIF.fin(s) - t) / 60_000) : 0;
    const heure = m.plateforme === "ios" ? `${t.getHours()}:${String(t.getMinutes()).padStart(2, "0")}` : NATIF.hm(t);
    const pictos = el("span", "pictos", el("i", "reseau"), el("i", "wifi"), el("i", "batterie"));
    // Android 16 : le suivi mis en avant (« Live Update ») s'affiche près de l'heure.
    const puce = m.plateforme === "android" && s && etat.vue !== "verrou" && el("span", "puce", `${restant} min`);
    $("barre-etat").replaceChildren(el("span", "heure", heure, puce), pictos);
    $("barre-bas").replaceChildren(m.plateforme === "android" && m.bas > 30 ? el("span", "boutons-android", el("i"), el("i"), el("i")) : el("span", "trait"));
  }

  function ilot(t, s) {
    const m = modele();
    const boite = $("ilot");
    boite.replaceChildren();
    boite.className = "";
    if (m.encoche !== "ilot" || !s || etat.vue === "verrou") return;
    if (etat.ilotOuvert) {
      boite.className = "ouvert";
      boite.append(NATIF.activite(s, t));
    } else {
      boite.className = "actif";
      const salle = el("span", "salle", s.cours.salle || s.cours.titre);
      salle.style.color = s.cours.couleur || "#FE90A3";
      boite.append(salle, el("span", "compte", NATIF.reste(NATIF.fin(s) - t)));
    }
  }

  function dessiner() {
    const t = maintenant();
    const e = eleve(t);
    const s = NATIF.suivi(e.cours, t);
    const m = modele();
    const natif = $("natif");
    $("site").hidden = etat.vue !== "app";
    natif.hidden = etat.vue === "app";
    $("ecran").dataset.vue = etat.vue;
    if (etat.vue !== "app") {
      const vue = { ...etat, modele: m };
      const defilement = natif.firstElementChild?.scrollTop ?? 0;
      natif.replaceChildren(etat.vue === "accueil" ? NATIF.ecranWidgets(vue, e, t)
        : etat.vue === "verrou" ? NATIF.ecranVerrou(vue, e, t)
          : NATIF.ecranNotifs(vue, e, t, etat.arrivees));
      natif.firstElementChild.scrollTop = defilement;
    }
    couleurs();
    barres(t, s);
    ilot(t, s);
    $("heureTexte").textContent = etat.reel ? NATIF.hm(t) : NATIF.hm(new Date(2000, 0, 1, 0, etat.minutes));
    $("heure").disabled = $("jour").disabled = $("dateSite").disabled = etat.reel;
  }

  let finAlerte = 0;
  function faireArriver(genre) {
    const t = maintenant();
    etat.arrivees.push(genre);
    const bandeau = $("alerte");
    bandeau.replaceChildren(NATIF.notification(modele().plateforme, NATIF.alerte(genre, eleve(t), t)));
    bandeau.classList.add("visible");
    clearTimeout(finAlerte);
    finAlerte = setTimeout(() => bandeau.classList.remove("visible"), 4000);
    dessiner();
  }

  /* ── Réglages ── */

  function choisirTelephone() {
    etat.ilotOuvert = false;
    placer();
    const m = modele();
    poster("/commande", { action: "appareil", plateforme: m.plateforme, largeur: m.largeur, hauteur: m.hauteur - m.haut - m.bas });
    garder();
    dessiner();
  }

  $("modele").append(...Object.entries(MODELES).map(([nom, m]) => new Option(`${nom} · ${m.largeur} × ${m.hauteur}`, nom)));
  $("modele").value = etat.nom;
  $("modele").addEventListener("change", (e) => { etat.nom = e.target.value; choisirTelephone(); });

  document.querySelectorAll("[name=vue]").forEach((r) => {
    r.checked = r.value === etat.vue;
    r.addEventListener("change", () => { etat.vue = r.value; garder(); dessiner(); });
  });
  $("sombre").checked = etat.sombre;
  $("sombre").addEventListener("change", (e) => { etat.sombre = e.target.checked; poster("/commande", { action: "theme", sombre: etat.sombre }); garder(); dessiner(); });
  $("demo").addEventListener("change", (e) => poster("/commande", { action: "demo", actif: e.target.checked }));
  $("original").addEventListener("change", (e) => poster("/commande", { action: "original", actif: e.target.checked }));
  for (const [id, action] of [["retour", "retour"], ["recharger", "recharger"], ["connexion", "accueil"]]) {
    $(id).addEventListener("click", () => poster("/commande", { action }));
  }

  $("reel").checked = etat.reel;
  $("jour").value = etat.jour;
  $("heure").value = etat.minutes;
  // Le site lit la date en s'ouvrant : il se recharge avec celle choisie, ou avec la vraie.
  const daterSite = () => poster("/commande", { action: "moment", quand: $("dateSite").checked ? maintenant().getTime() : null });
  const redaterSite = () => { if ($("dateSite").checked) daterSite(); };
  $("dateSite").addEventListener("change", daterSite);
  $("reel").addEventListener("change", (e) => {
    etat.reel = e.target.checked;
    if (etat.reel && $("dateSite").checked) { $("dateSite").checked = false; daterSite(); }
    garder();
    dessiner();
  });
  $("jour").addEventListener("change", (e) => { if (e.target.value) etat.jour = e.target.value; dessiner(); redaterSite(); });
  $("heure").addEventListener("input", (e) => { etat.minutes = Number(e.target.value); garder(); dessiner(); });
  // Au lâcher du curseur seulement : le site ne se recharge pas à chaque cran.
  $("heure").addEventListener("change", redaterSite);

  for (const id of ["apparence", "salle", "prof", "opacite"]) {
    const champ = $(id);
    const coche = champ.type === "checkbox";
    champ[coche ? "checked" : "value"] = etat.options[id];
    champ.addEventListener("change", () => { etat.options[id] = coche ? champ.checked : champ.value; garder(); dessiner(); });
  }
  $("couleurs").append(...Object.entries(NATIF.ACCENTS).map(([nom, teinte]) => {
    const radio = el("input");
    Object.assign(radio, { type: "radio", name: "couleur", value: nom, checked: nom === etat.options.couleur, title: nom });
    radio.setAttribute("aria-label", nom);
    radio.style.setProperty("--teinte", teinte);
    radio.addEventListener("change", () => { etat.options.couleur = nom; garder(); dessiner(); });
    return radio;
  }));
  document.querySelectorAll("[data-alerte]").forEach((b) => b.addEventListener("click", () => faireArriver(b.dataset.alerte)));

  $("ilot").addEventListener("click", () => { etat.ilotOuvert = !etat.ilotOuvert; dessiner(); });
  $("accueil-physique").addEventListener("click", () => {
    etat.vue = etat.vue === "app" ? "accueil" : "app";
    document.querySelector(`[name=vue][value=${etat.vue}]`).checked = true;
    garder();
    dessiner();
  });

  /* ── Toucher et clavier, renvoyés au site ── */

  const site = $("site");
  const point = (e) => {
    const r = site.getBoundingClientRect();
    const m = modele();
    return { x: ((e.clientX - r.left) / r.width) * m.largeur, y: ((e.clientY - r.top) / r.height) * (m.hauteur - m.haut - m.bas) };
  };
  // Les évènements partent dans l'ordre : un glissement mélangé deviendrait un toucher.
  let file = Promise.resolve();
  const entree = (corps) => { file = file.then(() => poster("/entree", corps)); };
  let appuye = false;
  let dernierMouvement = 0;

  site.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    $("ecran").focus();
    appuye = true;
    site.setPointerCapture(e.pointerId);
    entree({ type: "touchStart", ...point(e) });
  });
  site.addEventListener("pointermove", (e) => {
    if (!appuye || performance.now() - dernierMouvement < 16) return;
    dernierMouvement = performance.now();
    entree({ type: "touchMove", ...point(e) });
  });
  for (const [evenement, type] of [["pointerup", "touchEnd"], ["pointercancel", "touchCancel"]]) {
    site.addEventListener(evenement, () => { if (appuye) entree({ type }); appuye = false; });
  }
  site.addEventListener("wheel", (e) => {
    e.preventDefault();
    entree({ type: "molette", ...point(e), dx: e.deltaX, dy: e.deltaY });
  }, { passive: false });

  $("ecran").addEventListener("keydown", (e) => {
    if (etat.vue !== "app" || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (e.key.length === 1) entree({ type: "texte", texte: e.key });
    else entree({ type: "touche", touche: e.key, maj: e.shiftKey });
  });
  $("ecran").addEventListener("paste", (e) => {
    e.preventDefault();
    entree({ type: "texte", texte: e.clipboardData.getData("text") });
  });

  /* ── Ce que dit le serveur ── */

  const flux = new EventSource("/flux");
  const ecouter = (type, faire) => flux.addEventListener(type, (e) => faire(JSON.parse(e.data)));
  let premier = true;
  ecouter("etat", (s) => {
    $("demo").checked = s.demo;
    $("original").checked = Boolean(s.original);
    $("demo").disabled = Boolean(s.original);
    $("dateSite").checked = s.decalage != null;
    $("erreur").textContent = s.erreur;
    // Au démarrage, le serveur prend le téléphone choisi ici.
    if (premier) {
      premier = false;
      choisirTelephone();
      if (s.sombre !== etat.sombre) poster("/commande", { action: "theme", sombre: etat.sombre });
    }
  });
  ecouter("image", (donnees) => { site.src = `data:image/jpeg;base64,${donnees}`; });
  ecouter("pont", (message) => {
    if (message.type === "agenda") etat.agenda = message;
    else if (message.type === "deconnexion") etat.agenda = null;
    else if (message.type === "theme") etat.theme = message;
    else return;
    dessiner();
  });
  ecouter("recharger", () => location.reload());
  ecouter("alerte", (message) => { $("erreur").textContent = message; });
  ecouter("confirmer", (message) => poster("/commande", { action: "confirmer", accepter: confirm(message) }));
  flux.addEventListener("error", () => { $("erreur").textContent = "L'aperçu est arrêté : relance-le."; premier = true; });

  addEventListener("resize", ajuster);
  placer();
  dessiner();
  // Les comptes à rebours avancent.
  setInterval(dessiner, 1000);
})();
