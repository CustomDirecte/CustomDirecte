/**
 * @fileOverview Briques des écrans de téléphone : panneau du bas, listes déroulantes au doigt, pages
 * redessinées à la place de celles du site, et barre du haut avec le titre de la page.
 */

(() => {
  if (!CD.extensionActive || !CD.appli) return;
  const { creer, appli } = CD;
  const racine = document.documentElement;
  // Dans les applications, l'écran est toujours un téléphone. Dans l'extension, la fenêtre le dit.
  appli.estTelephone = () => appli.telephone !== false;
  /** N'écrit que ce qui change : la page est observée, réécrire la même valeur la ferait tourner sans fin. */
  const marquer = (nom, valeur) => {
    if (valeur === undefined) delete racine.dataset[nom];
    else if (racine.dataset[nom] !== valeur) racine.dataset[nom] = valeur;
  };

  Object.assign(CD.ICONES, {
    "bell": ["M10.268 21a2 2 0 0 0 3.464 0", "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"],
    "sun": [["circle", { cx: 12, cy: 12, r: 4 }], "M12 2v2", "M12 20v2", "m4.93 4.93 1.41 1.41", "m17.66 17.66 1.41 1.41", "M2 12h2", "M20 12h2", "m6.34 17.66-1.41 1.41", "m19.07 4.93-1.41 1.41"],
    "moon": ["M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"],
    "sun-moon": ["M12 8a2.83 2.83 0 0 0 4 4 4 4 0 1 1-4-4", "M12 2v2", "M12 20v2", "m4.9 4.9 1.4 1.4", "m17.7 17.7 1.4 1.4", "M2 12h2", "M20 12h2", "m6.3 17.7-1.4 1.4", "m19.1 4.9-1.4 1.4"],
    "arrow-left": ["m12 19-7-7 7-7", "M19 12H5"],
    "arrow-right": ["M5 12h14", "m12 5 7 7-7 7"],
    "archive": [["rect", { x: 2, y: 3, width: 20, height: 5, rx: 1 }], "M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8", "M10 12h4"],
    "mail": [["rect", { x: 2, y: 4, width: 20, height: 16, rx: 2 }], "m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"],
    "mail-open": ["M21.2 8.4c.5.38.8.97.8 1.6v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0l8 6Z", "m22 10-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 10"],
    "list": ["M3 5h.01", "M3 12h.01", "M3 19h.01", "M8 5h13", "M8 12h13", "M8 19h13"],
    "square": [["rect", { x: 5, y: 3, width: 14, height: 18, rx: 2 }]],
    "columns-3": [["rect", { x: 3, y: 3, width: 18, height: 18, rx: 2 }], "M9 3v18", "M15 3v18"],
    "external-link": ["M15 3h6v6", "M10 14 21 3", "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"],
    "circle-check": [["circle", { cx: 12, cy: 12, r: 10 }], "m9 12 2 2 4-4"],
    "school": ["M14 22v-4a2 2 0 1 0-4 0v4", "m18 10 3.447 1.724a1 1 0 0 1 .553.894V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7.382a1 1 0 0 1 .553-.894L6 10", "M18 5v17", "m4 6 7.106-3.553a2 2 0 0 1 1.788 0L20 6", "M6 5v17", ["circle", { cx: 12, cy: 9, r: 2 }]],
  });

  /* ── Matières en abrégé ── */

  const ABREGES = [
    [/^math/, "Maths"], [/^phys/, "Phys.-ch."], [/^franc/, "Français"], [/^histoire.*geopol|^hggsp/, "HGGSP"],
    [/^hist/, "Hist.-géo"], [/^ang/, "Anglais"], [/^esp/, "Espagnol"], [/^all/, "Allemand"], [/^ital/, "Italien"],
    [/^sciences? de la vie|^s\.?v\.?t/, "SVT"], [/^sciences? eco|^s\.?e\.?s\b/, "SES"], [/^(education physique|e\.?p\.?s\b)/, "EPS"],
    [/^enseignement scient/, "Ens. sci."], [/moral.*civique|^e\.?m\.?c\b/, "EMC"], [/^philo/, "Philo"],
    [/^numerique et sciences|^n\.?s\.?i\b/, "NSI"], [/^sciences numeriques|^s\.?n\.?t\b/, "SNT"], [/^humanites|^h\.?l\.?p\b/, "HLP"],
    [/^art/, "Arts"], [/musicale|^musique/, "Musique"], [/^techno/, "Techno"], [/^accompagnement/, "AP"], [/^vie de classe/, "Vie classe"],
  ];

  /** « SCIENCES ECONOMIQUES ET SOCIALES » → « SES » : 10 caractères au plus. */
  function court(titre) {
    const texte = String(titre ?? "").trim();
    const simple = texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const connu = ABREGES.find(([motif]) => motif.test(simple));
    if (connu) return connu[1];
    const lisible = CD.nomLisible(texte);
    if (lisible.length <= 10) return lisible;
    const mot = lisible.split(/[\s-]+/)[0];
    return mot.length <= 10 ? mot : `${mot.slice(0, 8)}.`;
  }

  /* ── Panneau du bas ── */

  const panneaux = new Set();

  /**
   * Panneau qui monte du bas de l'écran. `remplir(corps, fermer)` le remplit.
   * @returns {{ fermer: () => void, corps: HTMLElement, element: HTMLDialogElement }}
   */
  function feuille({ titre, classe = "", remplir, surFermeture, outils = [] }) {
    const element = creer("dialog", { className: `cd-m-feuille ${classe}` });
    const corps = creer("div", { className: "cd-m-feuille-corps" });
    const fermer = () => { if (element.open) element.close(); };
    const croix = CD.creerBoutonIcone("x", "Fermer", fermer);
    element.append(
      creer("div", { className: "cd-m-poignee", attributs: { "aria-hidden": "true" } }),
      creer("header", { className: "cd-m-feuille-tete" }, creer("h2", { textContent: titre }), ...outils, croix),
      corps);
    // Un appui hors du panneau le ferme.
    element.addEventListener("click", (e) => { if (e.target === element) fermer(); });
    element.addEventListener("close", () => {
      panneaux.delete(commande);
      element.remove();
      surFermeture?.();
    });
    const commande = { fermer, corps, element };
    document.body.append(element);
    panneaux.add(commande);
    element.showModal();
    remplir(corps, fermer);
    return commande;
  }

  /** Ferme le dernier panneau ouvert. Vrai s'il y en avait un. */
  function fermerPanneau() {
    const dernier = [...panneaux].at(-1);
    dernier?.fermer();
    return Boolean(dernier);
  }

  /* ── Listes déroulantes ── */

  /**
   * Les listes du téléphone s'ouvrent mal dans certaines vues : on les remplace par un panneau du bas.
   * La liste d'origine reste en place et reçoit le choix comme d'habitude.
   */
  function choisir(select) {
    if (select.disabled || select.multiple) return;
    const titre = select.ariaLabel || select.labels?.[0]?.textContent.trim() || select.closest("label, .cd-reglage, .cd-bac-reglage")?.querySelector("span")?.textContent.trim() || "Choisir";
    feuille({
      titre,
      classe: "cd-m-liste-choix",
      remplir(corps, fermer) {
        const ligne = (option) => {
          const bouton = creer("button", { type: "button", className: "cd-m-choix", disabled: option.disabled, ariaPressed: String(option.selected) },
            creer("span", { textContent: option.textContent }), option.selected ? CD.icone("check", 18) : null);
          bouton.addEventListener("click", () => {
            fermer();
            if (select.value === option.value && option.selected) return;
            select.value = option.value;
            select.dispatchEvent(new Event("input", { bubbles: true }));
            select.dispatchEvent(new Event("change", { bubbles: true }));
          });
          return bouton;
        };
        for (const enfant of select.children) {
          if (enfant.tagName === "OPTGROUP") corps.append(creer("h3", { textContent: enfant.label }), ...[...enfant.children].map(ligne));
          else corps.append(ligne(enfant));
        }
      },
    });
  }

  const listeVisee = (e) => (appli.estTelephone() ? e.target.closest?.("select:not([multiple])") : null);
  let depart = null;
  addEventListener("touchstart", (e) => { depart = listeVisee(e) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { capture: true, passive: true });
  // Sans glissement du doigt : un appui. La liste d'origine ne s'ouvre pas.
  addEventListener("touchend", (e) => {
    const select = listeVisee(e);
    const fin = e.changedTouches[0];
    if (!select || !depart || Math.hypot(fin.clientX - depart.x, fin.clientY - depart.y) > 10) return;
    e.preventDefault();
    choisir(select);
  }, { capture: true, passive: false });
  addEventListener("mousedown", (e) => {
    const select = listeVisee(e);
    if (!select) return;
    e.preventDefault();
    choisir(select);
  }, true);

  /* ── Pages redessinées ── */

  const pages = [];
  let courante = null; // { page, hote, vue, adresse }
  const originales = new Set(); // pages dont on montre la version du site, jusqu'à nouvel ordre

  /**
   * Remplace l'affichage d'une page du site.
   * @param {object} page
   * @param {string} page.code
   * @param {RegExp} page.adresse - Appliquée à `location.pathname`.
   * @param {(hote: HTMLElement, contexte: { id: string, type: string }) => { dessiner: () => void, detruire?: () => void }} page.creer
   */
  const ajouterPage = (page) => { pages.push(page); };

  function contexte() {
    const [, type, id] = /^\/([EPA-Z])\/(\d+)/.exec(location.pathname) ?? [];
    if (id) return { type, id };
    let compte = null;
    try { compte = CD.site.service("comptes").currentUser; } catch { /* pas encore chargé */ }
    return { type: compte?.typeCompte ?? "E", id: String(compte?.id ?? "") };
  }

  function retirer() {
    if (!courante) return;
    courante.vue.detruire?.();
    courante.hote.remove();
    courante = null;
    delete racine.dataset.cdVue;
  }

  /** Monte, met à jour ou retire la page redessinée selon l'adresse. Appelée à chaque changement de la page. */
  let derniere = "";
  function suivre() {
    const principal = document.querySelector("#main");
    const adresse = location.pathname;
    // Une nouvelle page s'ouvre en haut : sinon elle garde le défilement de la précédente.
    if (principal && adresse !== derniere) {
      derniere = adresse;
      principal.scrollTop = 0;
    }
    // Sur ordinateur, seules les pages qui le demandent ajoutent leur contenu, au-dessus de celui du site.
    const telephone = appli.estTelephone();
    const page = principal && !document.querySelector("ed-login")
      ? pages.find((p) => (telephone || p.bureau?.()) && p.adresse.test(adresse)) : null;
    if (courante && (courante.page !== page || courante.adresse !== adresse || courante.telephone !== telephone || !courante.hote.isConnected)) retirer();
    if (!page) return;
    if (!courante) {
      const hote = creer("div", { className: telephone ? "cd-m-vue" : "cd-m-vue cd-m-bureau", attributs: { "data-vue": page.code } });
      principal.prepend(hote);
      courante = { page, hote, adresse, telephone, vue: page.creer(hote, contexte(), telephone) };
      courante.vue.dessiner();
    }
    // Une page qui se mêle à celle du site remet ses blocs en place quand le site redessine la sienne.
    courante.vue.placer?.();
    marquer("cdOrigine", telephone && originales.has(page.code) ? page.code : undefined);
    marquer("cdVue", telephone ? page.code : undefined);
  }

  /** Montre la page d'EcoleDirecte à la place de la nôtre, ou revient à la nôtre. */
  function origine(code, oui = true) {
    if (oui) originales.add(code);
    else originales.delete(code);
    suivre();
  }

  const ONGLETS = { ACCUEIL: "accueil", EDT: "edt", CAHIER_DE_TEXTES: "devoirs", NOTES: "notes" };

  /** Vrai si cet onglet montre la version du site de sa page : on revient alors à la nôtre. */
  function origineAffichee(codeMenu) {
    if (!racine.dataset.cdOrigine || racine.dataset.cdOrigine !== ONGLETS[codeMenu]) return false;
    origine(racine.dataset.cdOrigine, false);
    return true;
  }

  /** Bouton pour revenir de la page du site à la nôtre. */
  let retour = null;
  function dessinerRetour() {
    const code = racine.dataset.cdOrigine;
    if (!code) { retour?.remove(); retour = null; return; }
    if (retour?.isConnected) return;
    retour = creer("button", { type: "button", className: "cd-m-flottant" }, CD.icone("arrow-left", 16), "Vue téléphone");
    retour.addEventListener("click", () => origine(racine.dataset.cdOrigine, false));
    document.body.append(retour);
  }

  const redessiner = () => courante?.vue.dessiner();
  CD.surReglages(redessiner);

  /* ── Barre du haut ── */

  const boutonsHaut = []; // { id, creer() → élément, actualiser(élément) }

  /** Ajoute un bouton à droite de la barre du haut. */
  const ajouterBoutonHaut = (bouton) => { boutonsHaut.push(bouton); };

  // « /Eleves/42/Notes » dans le menu, « /E/42/Notes » dans l'adresse.
  const chemin = (adresse) => String(adresse).replace(/\/+$/, "").toLowerCase().replace(/^\/(e|eleves)\/\d+/, "/e");

  function titreDeLaPage() {
    const ici = chemin(location.pathname);
    if (/^(\/(accueil|famille|eleve|personnel|enseignant|e(\/accueil)?))?$/.test(ici)) return "Accueil";
    const entree = CD.entreesMenu().find((e) => e.route && e.code !== "ACCUEIL" && (ici === chemin(e.route) || ici.startsWith(`${chemin(e.route)}/`)));
    return entree?.titre || document.querySelector("#main .entete-page h1")?.textContent.trim() || "";
  }

  function dessinerHaut() {
    const telephone = appli.estTelephone();
    const barre = document.querySelector("#header-commun");
    const connecte = barre && (telephone ? racine.hasAttribute("data-cd-barre") : !document.querySelector("ed-login") && CD.entreesMenu().length > 0);
    if (!connecte) {
      if (!telephone) barre?.querySelector(".cd-m-haut")?.remove();
      return;
    }
    let titre = barre.querySelector(".cd-m-titre");
    if (telephone) {
      if (!titre) {
        titre = creer("h1", { className: "cd-m-titre" });
        barre.prepend(titre);
      }
      const texte = titreDeLaPage();
      if (titre.textContent !== texte) titre.textContent = texte;
    } else titre?.remove();
    let droite = barre.querySelector(".cd-m-haut");
    if (!droite) {
      droite = creer("div", { className: "cd-m-haut" });
      if (telephone) titre.after(droite);
      else {
        // Juste avant le compte, à droite de la barre du site.
        const compte = barre.querySelector(".menu-compte-infos, .avatar-dropdown, ed-menu-compte, .ed-dropdown")?.closest("#header-commun > *, #header-commun > * > *");
        if (compte) compte.before(droite);
        else barre.append(droite);
      }
    }
    for (const b of boutonsHaut) {
      let element = droite.querySelector(`[data-bouton="${b.id}"]`);
      if (b.visible && !b.visible()) { element?.remove(); continue; }
      if (!element) {
        element = b.creer();
        element.dataset.bouton = b.id;
        droite.append(element);
      }
      b.actualiser?.(element);
    }
  }

  appli.court = court;
  appli.vues = { origineAffichee, feuille, fermerPanneau, choisir, ajouterPage, suivre, origine, redessiner, dessinerRetour, contexte, ajouterBoutonHaut, dessinerHaut };
})();
