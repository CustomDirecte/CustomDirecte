/**
 * @fileOverview Capture de la structure d'une page, sans données personnelles.
 * On garde balises, id, classes et rôles. Aucun texte n'est copié (ni nom, ni note).
 */

const CAPTURE_MAX_LIGNES = 1500;
const CAPTURE_IGNORE = /^(script|style|link|noscript|iframe|nordpass-.*)$/;

/**
 * Nom de la page courante, tiré de l'URL (/E/<id>/Notes → "Notes").
 * @param {string} pathname
 * @returns {string}
 */
function pageCourante(pathname) {
  if (pathname.startsWith("/login")) return "login";
  const m = pathname.match(/^\/[A-Z]\/\d+(?:\/([^/]+))?/);
  return m ? m[1] || "Accueil" : "inconnue";
}

/** Décrit un élément : balise#id.classes[role]. Les nombres longs des id sont masqués. */
function decrireElement(el) {
  const id = el.id ? `#${el.id.replace(/\d{3,}/g, "N")}` : "";
  const classes = [...el.classList].map((c) => `.${c}`).join("");
  const attrs = ["role", "aria-selected"]
    .filter((a) => el.hasAttribute(a))
    .map((a) => `[${a}=${el.getAttribute(a)}]`)
    .join("");
  return el.localName + id + classes + attrs;
}

/**
 * Arbre indenté de la page. Les frères de structure identique sont regroupés (×n).
 * @param {Element} racine
 * @returns {string}
 */
function capturerStructure(racine) {
  const arbre = (el, niveau) => {
    if (CAPTURE_IGNORE.test(el.localName)) return [];
    const lignes = ["  ".repeat(niveau) + decrireElement(el)];
    if (el.localName === "svg") return lignes;

    const groupes = new Map();
    for (const enfant of el.children) {
      const bloc = arbre(enfant, niveau + 1);
      if (!bloc.length) continue;
      const cle = bloc.join("\n");
      if (groupes.has(cle)) groupes.get(cle).n++;
      else groupes.set(cle, { bloc, n: 1 });
    }
    for (const { bloc, n } of groupes.values()) {
      if (n > 1) bloc[0] += `  ×${n}`;
      for (const ligne of bloc) lignes.push(ligne);
    }
    return lignes;
  };

  const lignes = arbre(racine, 0);
  const coupe = lignes.length > CAPTURE_MAX_LIGNES;
  return [
    `Page : ${pageCourante(location.pathname)}`,
    ...lignes.slice(0, CAPTURE_MAX_LIGNES),
    ...(coupe ? [`… coupé (${lignes.length} lignes au total)`] : []),
  ].join("\n");
}
