/**
 * @fileOverview Petits outils communs : mémoire, dates, éléments HTML, icônes, noms de matières.
 */

/** Page de l'extension sur la boutique du navigateur. */
CD.BOUTIQUE = navigator.userAgent.includes("Firefox")
  ? { nom: "Firefox", lien: "https://addons.mozilla.org/firefox/addon/customdirecte/", avis: "reviews/" }
  : { nom: "Chrome", lien: "https://chromewebstore.google.com/detail/customdirecte/ngibpoegkheookihjcnjihkfhfnglfei", avis: "/reviews" };

/** Relit une valeur enregistrée dans ce navigateur. Illisible ou absente : `defaut`. */
CD.lireMemoire = (cle, defaut = null) => {
  try {
    return JSON.parse(localStorage.getItem(cle)) ?? defaut;
  } catch {
    return defaut;
  }
};

/** Enregistre une valeur, ou l'efface si elle est `null`. */
CD.ecrireMemoire = (cle, valeur) => {
  if (valeur === null) localStorage.removeItem(cle);
  else localStorage.setItem(cle, JSON.stringify(valeur));
};

/** AAAA-MM-JJ, à l'heure locale. */
CD.iso = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

/** +0,21 ou −0,08. */
CD.signer = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${CD.formater(Math.abs(n))}`;

/** Crée un élément. Les textes passent par `textContent` : jamais de HTML venu d'ailleurs. */
CD.creer = (balise, { attributs, ...proprietes } = {}, ...enfants) => {
  const element = Object.assign(document.createElement(balise), proprietes);
  for (const [nom, valeur] of Object.entries(attributs ?? {})) element.setAttribute(nom, valeur);
  element.append(...enfants.flat().filter((e) => e !== null && e !== undefined && e !== false));
  return element;
};

/** Crée un élément SVG. */
CD.creerSvg = (balise, attributs = {}, ...enfants) => {
  const element = document.createElementNS("http://www.w3.org/2000/svg", balise);
  for (const [nom, valeur] of Object.entries(attributs)) element.setAttribute(nom, valeur);
  element.append(...enfants.flat().filter(Boolean));
  return element;
};

/** Icône décorative, à la couleur du texte. */
CD.icone = (nom, taille = 18) => CD.creerSvg("svg", {
  viewBox: "0 0 24 24", width: taille, height: taille, fill: "none", stroke: "currentColor", class: "cd-icone",
  "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true",
}, CD.ICONES[nom].map((trace) => (typeof trace === "string" ? CD.creerSvg("path", { d: trace }) : CD.creerSvg(...trace))));

/** Bouton avec les classes du site. */
CD.creerAction = (texte, action, classes = "btn-outline-primary") => {
  const bouton = CD.creer("button", { type: "button", className: `btn ${classes}`, textContent: texte });
  bouton.addEventListener("click", action);
  return bouton;
};

/** Bouton réduit à une icône. `aide` sert d'infobulle et de nom accessible. */
CD.creerBoutonIcone = (icone, aide, action, classe = "") => {
  const bouton = CD.creer("button", { type: "button", className: `cd-bouton-icone ${classe}`, title: aide, ariaLabel: aide }, CD.icone(icone));
  bouton.addEventListener("click", action);
  return bouton;
};

/**
 * Choix entre quelques valeurs, tous visibles.
 * @param {{ nom: string, choix: Record<string, string>, valeur: string, changer: (valeur: string) => void }} options
 */
CD.creerSegments = ({ nom, choix, valeur, changer }) => {
  const groupe = CD.creer("div", { className: "cd-segments", attributs: { role: "group", "aria-label": nom } });
  groupe.append(...Object.entries(choix).map(([v, texte]) => {
    const bouton = CD.creer("button", { type: "button", textContent: texte, ariaPressed: String(v === String(valeur)) });
    bouton.addEventListener("click", () => {
      for (const b of groupe.children) b.ariaPressed = String(b === bouton);
      changer(v);
    });
    return bouton;
  }));
  return groupe;
};

(() => {
  // Mots dont l'établissement perd les accents en écrivant tout en majuscules.
  const ACCENTS = {
    francais: "français", mathematiques: "mathématiques", geographie: "géographie", geopolitique: "géopolitique", education: "éducation",
    economiques: "économiques", economie: "économie", ecrit: "écrit", generale: "générale", generales: "générales", numerique: "numérique",
    numeriques: "numériques", ingenierie: "ingénierie", developpement: "développement", litterature: "littérature", etrangere: "étrangère",
    etrangeres: "étrangères", complementaires: "complémentaires", specialite: "spécialité", theatre: "théâtre", cinema: "cinéma",
    etude: "étude", etudes: "études", systeme: "système", systemes: "systèmes", modele: "modèle", societe: "société", securite: "sécurité",
    sante: "santé", grec: "grec", methodologie: "méthodologie", electricite: "électricité", electronique: "électronique",
    prevention: "prévention", vie: "vie", themes: "thèmes", algebre: "algèbre", realite: "réalité", metier: "métier", metiers: "métiers",
  };
  // Sigles à laisser en majuscules. Les autres mots de moins de trois lettres sont des articles.
  const SIGLES = /^(LV[ABC\d]*|LVA|LVB|LCA|LLCER|LLCE|EPS|EMC|SVT|SES|SNT|NSI|HGGSP|HLP|PSE|DNL|CDI|SI|TP|TD|AP|BTS|CGE|[A-Z]*\d+[A-Z\d]*)$/;

  /** "HISTOIRE-GEOGRAPHIE" → "Histoire-géographie". Un nom déjà en minuscules ne change pas. */
  CD.nomLisible = (nom) => {
    const texte = String(nom ?? "");
    if (texte !== texte.toUpperCase()) return texte;
    const lisible = texte.replace(/(?<!\p{L})(?:\p{L}\.){2,}\p{L}?(?!\p{L})|[\p{L}\d]+/gu, (mot) => (SIGLES.test(mot) || mot.includes(".") ? mot : ACCENTS[mot.toLowerCase()] ?? mot.toLowerCase()));
    return lisible.replace(/^\P{L}*\p{L}/u, (debut) => debut.toUpperCase());
  };
})();
