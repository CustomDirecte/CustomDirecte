/**
 * @fileOverview Reconnaît les matières du relevé d'après leur nom, pour les associer à celles du bac.
 * Aucun accès au site.
 *
 * Chaque établissement écrit ses matières à sa façon. Le nom est d'abord simplifié (`simplifier`) :
 * "ENS. MORAL & CIVIQUE" → "ens moral civique". Les motifs ci-dessous ne voient que cette forme.
 */

(() => {
  /** Minuscules, sans accents ni ponctuation. */
  const simplifier = (nom) => String(nom ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, " ").trim();

  const SPECIALITE = /\b(?:spe|specialites?|eds)\b/;
  const EN_PLUS = /\b(?:opt|option|options|facultati\w*|euro\w*|dnl|section|atelier|ap|accompagnement|soutien|aide|tutorat)\b/;

  // `oui` : le nom correspond. `non` : il désigne en fait une autre matière.
  const MOTIFS = {
    hg: { oui: /\bh ?g\b|\bhist\w*|\bgeo(?:g\w*)?\b/, non: /geopol|\bs\w* po\w*\b|\barts?\b|\blitt|\bsciences\b/ },
    emc: { oui: /\be ?m ?c\b|\b(?:ens\w*|educ?\w*|instr\w*) (?:moral\w*|civi\w*)|\bmorale?\b.*\bcivi\w*|\bcivique\b/, non: /\bhist|\bgeo/ },
    sciences: { oui: /\bens\w*(?: commun)?(?: de)? sci\w*|\bscientifique\b|\be ?s ?m\b/, non: /\bcultures?\b/ },
    eps: { oui: /\be ?p ?s\b|\bed\w*(?: \w+)? phys\w*|\bphys\w*(?: et)? sport\w*|\bsporti(?:f|ve)s?\b|\bsports?\b/, non: /\bpratiques?\b|\beppcs\b|\bchim/ },
    maths: { oui: /\bmath\w*/, non: /\bphys|\bscient|\bcompl|\bexpert|\bspecifique/ },
    francais: { oui: /\bfr(?:anc(?:ais)?)?\b|\blettres\b|\blitterature francaise\b/, non: /\bhuman|\bphilo|\blangue etrangere\b|\bfle\b|\bantiq/ },
  };

  const LANGUE = /\b(?:angl\w*|english|esp|espa\w*|all|alle\w*|ital\w*|port\w*|chin\w*|arabe|russe|japon\w*|coreen|neerl\w*|hebreu|turc|polon\w*|breton|basque|catalan|occitan|corse|creole|lv ?[ab12]|langues? vivantes?)\b/;
  const PAS_LANGUE = /\bllcer?\b|\bamc\b|\blitt|\bcivil|\bmonde\b|\blv ?(?:c|3)\b|\bvivante (?:c|3)\b|\betlv\b|\btechno/;
  const LANGUE_A = /\blv ?(?:a|1)\b|\bvivante (?:a|1)\b/;
  const LANGUE_B = /\blv ?(?:b|2)\b|\bvivante (?:b|2)\b/;

  // Enseignements de spécialité de la voie générale.
  const SPECIALITES = [
    /\bmath\w*/, /\bphys\w*(?: et)? ?chim\w*|\bs?pc\b|\bp c\b/, /\bs ?v ?t\b|\bsc\w*(?: de)?(?: la)? vie\b/, /\bs ?e ?s\b|\bsc\w* eco\w*|\beco\w*(?: et)? soc\w*/,
    /\bhggsp\b|\bgeopol\w*|\bsc\w* po\w*\b/, /\bh ?l ?p\b|\bhumanit\w*/, /\bllcer?\b|\bamc\b|\blangues?\b.*\blitt\w*|\bmonde contemp\w*/, /\bn ?s ?i\b|\bnumerique\b.*\binfo\w*/,
    /\bs ?i\b|\bsc\w*(?: de)?(?: l)? inge\w*/, /\barts?\b|\btheatre\b|\bcinema\b|\bmusique\b|\bdanse\b|\bcirque\b/, /\bllca\b|\blitt\w*.*\bantiq\w*/, /\bbio\w* eco\w*/, /\beppcs\b|\bpratiques?\b.*\bsporti\w*/,
  ];
  const PAS_SPECIALITE = /\bcompl|\bexpert|\bscient|\bspecifique/;

  // Les deux épreuves de spécialité de chaque série technologique, dans l'ordre de `CD.bac.SERIES`.
  const PHYSIQUE_MATHS = /\bphys\w*.*\b(?:math|chim)\w*|\bpc ?m\b/;
  const SERIES = {
    STMG: [/\bdroit\b/, /\bmanag\w*|\bgestion\b|\bmsgn\b|\bsgn\b|\bmercat\w*|\brh ?c?\b|\bressources humaines\b/],
    ST2S: [/\bchim\w*|\bphysio\w*|\bpatho\w*|\bc?bph\b/, /\bst ?s ?s\b|\bsanit\w*/],
    STI2D: [PHYSIQUE_MATHS, /\bi?2i2d\b|\bi2d\b|\binge\w*|\binnov\w*|\bdev\w* dur\w*/],
    STL: [PHYSIQUE_MATHS, /\bbio\w*|\bb ?b ?b\b|\bspcl\b|\blaboratoire\b/],
    STD2A: [/\banalyse\b|\bmethodes\b/, /\bconcept\w*|\bcreation\b/],
    STHR: [/\beco\w*.*\b(?:gest|hotel)\w*|\begh\b/, /\bculin\w*|\bcuisine\b|\bservices?\b|\bstcs?\b/],
    S2TMD: [/\bcultures?\b|\bcsa\b/, /\bpratiques?\b/],
  };

  const normal = (m) => !EN_PLUS.test(m.simple);
  const specialite = (m) => SPECIALITE.test(m.simple);

  /** Matières qui peuvent remplir une ligne, la plus probable en premier. */
  function chercher(code, matieres) {
    const { oui, non } = MOTIFS[code];
    return matieres.filter((m) => normal(m) && !specialite(m) && oui.test(m.simple) && !non.test(m.simple));
  }

  /** LV1 et LV2 quand c'est écrit. Sinon l'anglais passe en langue A, et l'autre langue en B. */
  function chercherLangues(matieres) {
    const langues = matieres.filter((m) => normal(m) && !specialite(m) && LANGUE.test(m.simple) && !PAS_LANGUE.test(m.simple));
    const a = langues.filter((m) => LANGUE_A.test(m.simple));
    const b = langues.filter((m) => LANGUE_B.test(m.simple));
    const libres = langues.filter((m) => !a.includes(m) && !b.includes(m)).sort((x, y) => /\bang|\benglish/.test(y.simple) - /\bang|\benglish/.test(x.simple));
    if (!a.length && libres.length) a.push(libres.shift());
    if (!b.length && libres.length) b.push(libres.shift());
    return { lva: a, lvb: b };
  }

  const chercherSpecialites = (matieres) => matieres.filter((m) => normal(m) && !PAS_SPECIALITE.test(m.simple)
    && (specialite(m) || SPECIALITES.some((motif) => motif.test(m.simple))));

  /**
   * Associe les matières du relevé aux lignes du bac.
   * @param {{ voie: string, serie: string }} etat
   * @param {{ cle: string, nom: string }[]} matieres
   * @returns {Map<string, { possibles: object[], choix: object[] }>} Par ligne. `choix` : à prendre d'office,
   *   vide s'il faut demander. Plusieurs choix comptent ensemble (histoire et géographie séparées).
   */
  function associer({ voie, serie }, matieres) {
    const toutes = matieres.map((m) => ({ ...m, simple: simplifier(m.nom) }));
    const lignes = new Map();
    const poser = (id, possibles, choix = possibles.slice(0, 1)) => lignes.set(id, { possibles, choix });
    const generale = voie === "generale";

    const hg = chercher("hg", toutes);
    const ensemble = hg.filter((m) => /\bh ?g\b|\bhist\w*.*\bgeo/.test(m.simple));
    const histoire = hg.find((m) => /\bhist/.test(m.simple));
    const geographie = hg.find((m) => /\bgeo/.test(m.simple));
    const choixHg = ensemble.length ? ensemble.slice(0, 1) : [...new Set([histoire, geographie])].filter(Boolean);
    const { lva, lvb } = chercherLangues(toutes);
    const maths = chercher("maths", toutes);
    const sciences = chercher("sciences", toutes);

    const communes = { hg: [hg, choixHg], emc: [chercher("emc", toutes)], lva: [lva], lvb: [lvb], eps: [chercher("eps", toutes)], ...(generale ? { sciences: [sciences] } : { maths: [maths] }) };
    for (const [code, [possibles, choix]] of Object.entries(communes)) for (const annee of ["p", "t"]) poser(`${code}-${annee}`, possibles, choix);

    const francais = chercher("francais", toutes);
    poser("francais-ecrit", francais);
    poser("francais-oral", francais);

    const mathsSpecialite = toutes.filter((m) => normal(m) && /\bmath\w*/.test(m.simple) && !PAS_SPECIALITE.test(m.simple) && !/\bphys/.test(m.simple));
    poser("maths-anticipees", generale ? [...mathsSpecialite, ...sciences] : maths);

    if (generale) {
      const specialites = chercherSpecialites(toutes);
      // S'il y en a plusieurs, seul l'élève sait laquelle il abandonne.
      poser("specialite-p", specialites, specialites.length === 1 ? specialites : []);
    } else {
      const parEpreuve = SERIES[serie].map((motif) => toutes.filter((m) => normal(m) && motif.test(m.simple)));
      poser("specialite-p", [...new Set(parEpreuve.flat())], []);
    }
    return lignes;
  }

  const NUMERO = [/\b(?:1|1er|1ere|premier|i)\b/, /\b(?:2|2e|2nd|2eme|deuxieme|second|ii)\b/, /\b(?:3|3e|3eme|troisieme|iii)\b/];

  /**
   * Découpage de l'année suivi par l'établissement.
   * @param {{ periode: string }[]} periodes - Sans l'année entière ni les examens blancs.
   * @returns {{ nombre: 2|3, rang: (periode: object) => number }|null} `rang` : 0 pour la première, -1 si inconnu.
   */
  function detecterDecoupage(periodes) {
    const noms = periodes.map((p) => simplifier(p.periode));
    const compter = (motif) => noms.filter((n) => motif.test(n)).length;
    const [trimestres, semestres] = [compter(/\btrim/), compter(/\bsem/)];
    let nombre = null;
    if (trimestres || semestres) nombre = trimestres >= semestres ? 3 : 2;
    else if (periodes.length === 2 || periodes.length === 3) nombre = periodes.length;
    if (!nombre) return null;
    return {
      nombre,
      rang(periode) {
        const nom = simplifier(periode.periode).replace(/(\d)(?:er|ere|e|nd|eme)\b/, "$1");
        const ecrit = NUMERO.findIndex((motif) => motif.test(nom));
        const rang = ecrit >= 0 ? ecrit : periodes.indexOf(periode);
        return rang < nombre ? rang : -1;
      },
    };
  }

  /** "TG2" → "terminale", "1STMG" → "premiere", null sinon. */
  function detecterAnnee(classe) {
    const nom = simplifier(classe);
    if (/^t(?:erm\w*|le)?(?:\b|\d|g|s|es\b|l\b)/.test(nom)) return "terminale";
    return /^(?:1|prem)/.test(nom) ? "premiere" : null;
  }

  Object.assign(CD.bac, { simplifier, associer, detecterDecoupage, detecterAnnee });
})();
