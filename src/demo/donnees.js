/**
 * @fileOverview Données fictives du mode démo, au format des réponses d'EcoleDirecte.
 * Aucun accès au site. Une même date donne toujours les mêmes cours, devoirs et notes.
 */

(() => {
  // `cours` : [jour (1 = lundi), début, fin]. `niveau` : moyenne visée des notes.
  const MATIERES = [
    { code: "DFRAN", nom: "FRANCAIS", prof: "Mme DUPONT", salle: "B12", couleur: "#7dd3fc", coef: 4, niveau: 13,
      cours: [[1, "08:00", "09:00"], [3, "09:00", "10:00"], [4, "14:00", "16:00"]], sous: [["ECR", "ECRIT", 2], ["ORA", "ORAL", 1]],
      devoirs: ["Lire les chapitres 4 à 6 de <i>Bel-Ami</i> et relever les verbes de perception.", "Commentaire : rédiger l'introduction et le plan détaillé.", "Apprendre la leçon sur la métaphore filée."],
      seances: ["Lecture linéaire de l'incipit.", "Méthode du commentaire composé.", "Correction du devoir et reprise de la grammaire."] },
    { code: "DMATH", nom: "MATHEMATIQUES", prof: "M. MARTIN", salle: "A03", couleur: "#fca5a5", coef: 5, niveau: 15,
      cours: [[1, "09:00", "10:00"], [2, "10:00", "12:00"], [4, "08:00", "09:00"], [5, "10:00", "11:00"]],
      devoirs: ["Exercices 12, 14 et 17 page 86.", "Terminer la fiche sur les dérivées.", "Revoir les suites géométriques et refaire l'exemple du cours."],
      seances: ["Dérivée d'un produit : démonstration et exemples.", "Exercices sur les suites.", "Tableau de variations."] },
    { code: "DHIST", nom: "HISTOIRE-GEOGRAPHIE", prof: "Mme BERNARD", salle: "C21", couleur: "#fcd34d", coef: 3, niveau: 12,
      cours: [[2, "08:00", "10:00"], [5, "14:00", "15:00"]],
      devoirs: ["Compléter la carte des empires coloniaux.", "Fiche de révision sur la Troisième République.", "Lire le dossier page 112 et répondre aux questions."],
      seances: ["La République avant 1914.", "Étude de documents : l'affaire Dreyfus."] },
    { code: "DANGL", nom: "ANGLAIS LV1", prof: "Mrs SMITH", salle: "L02", couleur: "#c4b5fd", coef: 3, niveau: 16,
      cours: [[1, "10:00", "11:00"], [3, "10:00", "11:00"], [5, "09:00", "10:00"]],
      devoirs: ["Learn the vocabulary list, unit 5.", "Prepare a two-minute talk about your favourite place.", "Workbook page 34, exercises 1 to 3."],
      seances: ["Present perfect ou prétérit.", "Compréhension orale : a trip to Dublin."] },
    { code: "DESPA", nom: "ESPAGNOL LV2", prof: "M. GARCIA", salle: "L05", couleur: "#fdba74", coef: 2, niveau: 11,
      cours: [[2, "14:00", "15:00"], [4, "10:00", "11:00"]],
      devoirs: ["Conjuguer les verbes de la fiche au subjonctif présent.", "Escribir diez líneas sobre las vacaciones."],
      seances: ["Le subjonctif présent.", "Texte : una ciudad con historia."] },
    { code: "DPHYS", nom: "PHYSIQUE-CHIMIE", prof: "Mme PETIT", salle: "Labo 1", couleur: "#86efac", coef: 4, niveau: 14,
      cours: [[1, "14:00", "16:00"], [4, "11:00", "12:00"]],
      devoirs: ["Rédiger le compte rendu du TP sur les titrages.", "Exercices 5 et 8 page 140."],
      seances: ["TP : titrage colorimétrique.", "Tableau d'avancement d'une réaction."] },
    { code: "DSES", nom: "SCIENCES ECONOMIQUES ET SOCIALES", prof: "M. ROBERT", salle: "C10", couleur: "#f9a8d4", coef: 4, niveau: 13,
      cours: [[2, "15:00", "17:00"], [5, "08:00", "09:00"]],
      devoirs: ["Lire l'article sur le marché du travail et en tirer trois idées.", "Exercice sur l'élasticité-prix."],
      seances: ["Offre, demande et équilibre.", "Les défaillances du marché."] },
    { code: "DEPS", nom: "EDUCATION PHYSIQUE ET SPORTIVE", prof: "M. LEROY", salle: "Gymnase", couleur: "#a3e635", coef: 2, niveau: 15,
      cours: [[5, "15:00", "17:00"]], devoirs: ["Apporter une tenue de rechange."], seances: ["Badminton : tournoi par équipes."] },
    { code: "DEMC", nom: "ENSEIGNEMENT MORAL ET CIVIQUE", prof: "Mme BERNARD", salle: "C21", couleur: "#fde68a", coef: 1, niveau: 14,
      cours: [[3, "11:00", "12:00"]], devoirs: ["Préparer un argument pour le débat."], seances: ["Débat : liberté d'expression et réseaux sociaux."] },
  ];

  const PREMIER_ID = 990_000_000;
  const JOURS_A_VENIR = 21;
  const ELEVES = 28;

  /** Entier stable tiré d'un texte (FNV-1a). */
  function tirage(texte) {
    let h = 2166136261;
    for (const c of texte) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    return (h ^ (h >>> 13)) >>> 0;
  }
  const choisir = (liste, texte) => liste[tirage(texte) % liste.length];
  const idDe = (texte) => PREMIER_ID + (tirage(texte) % 9_000_000);

  // Midi : un changement d'heure ne fait jamais passer au jour d'avant.
  const versDate = (jour) => new Date(`${jour}T12:00:00`);
  const versJour = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  const decaler = (jour, nombre) => { const d = versDate(jour); d.setDate(d.getDate() + nombre); return versJour(d); };
  function listerJours(debut, fin) {
    const jours = [];
    for (let j = debut; j <= fin; j = decaler(j, 1)) jours.push(j);
    return jours;
  }
  const coursDe = (matiere, jour) => matiere.cours.filter(([j]) => j === versDate(jour).getDay());
  const encoder = (html) => btoa(String.fromCharCode(...new TextEncoder().encode(html)));
  const virgule = (n) => n.toFixed(2).replace(/\.?0+$/, "").replace(".", ",");

  /* ── Emploi du temps ── */

  function listerCours(debut, fin) {
    return listerJours(debut, fin).flatMap((jour) => MATIERES.flatMap((m) => coursDe(m, jour).map(([, de, a]) => {
      const cle = `${jour}|${m.code}|${de}`;
      const sort = tirage(`etat|${cle}`) % 20;
      return {
        id: idDe(cle), text: m.nom, matiere: m.nom, codeMatiere: m.code, typeCours: "COURS",
        start_date: `${jour} ${de}`, end_date: `${jour} ${a}`, color: m.couleur, dispensable: false, dispense: 0,
        prof: m.prof, salle: sort === 1 ? "CDI" : m.salle, classe: "Classe démo", classeId: 0, classeCode: "DEMO",
        evenementId: 0, groupe: "", groupeCode: "", groupeId: 0, icone: "", isFlexible: false,
        isAnnule: sort === 0, isAbsenceProf: false, isModifie: sort === 1,
        contenuDeSeance: false, devoirAFaire: Boolean(devoirDe(m, jour)),
      };
    }))).sort((a, b) => a.start_date.localeCompare(b.start_date));
  }

  /* ── Cahier de textes ── */

  /** Devoir à rendre ce jour-là dans cette matière, ou null. */
  function devoirDe(matiere, jour) {
    const cle = `devoir|${jour}|${matiere.code}`;
    if (!coursDe(matiere, jour).length || tirage(cle) % 100 >= 45) return null;
    let donneLe = decaler(jour, -1);
    while (!coursDe(matiere, donneLe).length) donneLe = decaler(donneLe, -1);
    return { id: idDe(cle), donneLe, texte: choisir(matiere.devoirs, cle), interrogation: tirage(`interro|${cle}`) % 5 === 0 };
  }

  const estFait = (faits, devoir) => faits[devoir.id] ?? tirage(`fait|${devoir.id}`) % 3 === 0;

  /** Un jour du cahier de textes. Le contenu de séance n'existe qu'une fois le cours passé. */
  function lireJour(jour, aujourdhui, faits) {
    const matieres = MATIERES.filter((m) => coursDe(m, jour).length).flatMap((m) => {
      const devoir = devoirDe(m, jour);
      const seance = jour <= aujourdhui ? `<p>${choisir(m.seances, `seance|${jour}|${m.code}`)}</p>` : "";
      if (!devoir && !seance) return [];
      const id = devoir?.id ?? idDe(`cdt|${jour}|${m.code}`);
      const vide = { documents: [], commentaires: [], elementsProg: [], liensManuel: [] };
      return [{
        id, entityCode: "DEMO", entityLibelle: "Classe démo", entityType: "C", matiere: m.nom, codeMatiere: m.code, nomProf: m.prof,
        interrogation: Boolean(devoir?.interrogation), blogActif: false, nbJourMaxRenduDevoir: 0,
        contenuDeSeance: { idDevoir: id, contenu: seance && encoder(seance), ...vide },
        ...(devoir ? { aFaire: {
          idDevoir: id, contenu: encoder(`<p>${devoir.texte}</p>`), rendreEnLigne: false, donneLe: devoir.donneLe, saisieLe: devoir.donneLe,
          effectue: estFait(faits, devoir), ressource: "", documentsRendusDeposes: false, ressourceDocuments: [], documentsRendus: [],
          tags: [], cdtPersonnalises: [], contenuDeSeance: { contenu: "", ...vide }, ...vide,
        } } : {}),
      }];
    });
    return { date: jour, matieres };
  }

  /** Devoirs à venir, rangés par jour. */
  function listerDevoirs(aujourdhui, faits) {
    return Object.fromEntries(listerJours(aujourdhui, decaler(aujourdhui, JOURS_A_VENIR)).map((jour) => [jour, MATIERES.flatMap((m) => {
      const devoir = devoirDe(m, jour);
      return devoir ? [{
        idDevoir: devoir.id, donneLe: devoir.donneLe, matiere: m.nom, codeMatiere: m.code, interrogation: devoir.interrogation,
        aFaire: true, rendreEnLigne: false, documentsAFaire: false, effectue: estFait(faits, devoir), tags: [],
      }] : [];
    })]).filter(([, devoirs]) => devoirs.length));
  }

  /* ── Notes ── */

  const LIGNES = MATIERES.flatMap((m) => [
    { ...m, sousCode: "", libelle: m.nom, sousMatiere: false },
    ...(m.sous ?? []).map(([sousCode, libelle, coef]) => ({ ...m, sousCode, libelle, coef, sousMatiere: true, sous: undefined })),
  ]);

  /** Quelques notes par ligne, réparties sur les jours de cours déjà passés de la période. */
  function creerNotes({ idPeriode, dateDebut, dateFin }, aujourdhui) {
    const jours = listerJours(dateDebut, dateFin < aujourdhui ? dateFin : aujourdhui);
    return LIGNES.filter((l) => !l.sous).flatMap((l) => {
      const possibles = jours.filter((j) => coursDe(l, j).length);
      const nombre = Math.min(possibles.length, 2 + (tirage(`nombre|${idPeriode}|${l.code}${l.sousCode}`) % 3));
      return Array.from({ length: nombre }, (_, i) => {
        const cle = `note|${idPeriode}|${l.code}${l.sousCode}|${i}`;
        const hasard = tirage(cle);
        const sur = hasard % 5 === 0 ? 10 : 20;
        const ramenee = Math.min(20, Math.max(2, l.niveau - 4 + (tirage(`valeur|${cle}`) % 17) / 2));
        const classe = Math.min(17, Math.max(6, l.niveau - 3 + (tirage(`classe|${cle}`) % 9) / 2));
        const part = (n) => ((n * sur) / 20).toFixed(2);
        const date = possibles[Math.floor(((i + 0.5) * possibles.length) / nombre)];
        return {
          id: idDe(cle), devoir: choisir(["Contrôle", "Devoir maison", "Interrogation", "Évaluation de fin de chapitre"], `titre|${cle}`),
          codePeriode: idPeriode, codeMatiere: l.code, codeSousMatiere: l.sousCode, libelleMatiere: l.nom,
          typeDevoir: choisir(["DEVOIR SUR TABLE", "DEVOIR MAISON", "INTERROGATION"], `type|${cle}`), enLettre: false, commentaire: "",
          uncSujet: "", uncCorrige: "", coef: String(1 + (tirage(`coef|${cle}`) % 2)), noteSur: String(sur),
          valeur: hasard % 23 === 0 ? "Abs" : virgule((ramenee * sur) / 20), nonSignificatif: hasard % 17 === 0, valeurisee: false,
          date, dateSaisie: date, moyenneClasse: part(classe), minClasse: part(Math.min(ramenee, classe - 4)), maxClasse: part(Math.max(ramenee, classe + 3)),
          elementsProgramme: [],
        };
      });
    });
  }

  /** Moyennes « officielles » de la période, avec le calcul vérifié sur un vrai relevé. */
  function creerEnsemble(ensemble, notes, aujourdhui) {
    const lignes = LIGNES.map((l) => ({
      coef: l.coef, option: 0, sousMatiere: l.sousMatiere,
      notes: notes.filter((n) => n.codeMatiere === l.code && n.codeSousMatiere === l.sousCode).map((n) => {
        const valeur = CD.nombre(n.valeur);
        return { coef: CD.nombre(n.coef), ramenee: valeur === null || n.nonSignificatif ? null : CD.arrondir((valeur / Number(n.noteSur)) * 20) };
      }),
    }));
    CD.calculerMoyennes(lignes);
    const generale = CD.moyenneMatieres(lignes.filter((l) => !l.sousMatiere));
    const valeurs = (moyenne, decalage) => (moyenne === null
      ? { moyenne: "", moyenneClasse: "", moyenneMin: "", moyenneMax: "" }
      : {
        moyenne: CD.formater(moyenne), moyenneClasse: CD.formater(Math.max(5, moyenne - decalage)),
        moyenneMin: CD.formater(Math.max(1, moyenne - decalage - 5)), moyenneMax: CD.formater(Math.min(20, Math.max(moyenne, 15) + 1.5)),
      });
    const { moyenne, ...classe } = valeurs(generale, 1.2);
    return {
      ...ensemble, ...classe, moyenneGenerale: moyenne, dateCalcul: `${aujourdhui} 03:00`, nomPP: "M. MARTIN", nomCE: "", decisionDuConseil: "",
      appreciationPP: "", appreciationCE: "", appreciationVS: "", appreciationCN: "", appreciationGeneraleClasse: "", disciplinesSimulation: [],
      disciplines: LIGNES.map((l, i) => ({
        id: PREMIER_ID + i, codeMatiere: l.code, codeSousMatiere: l.sousCode, discipline: l.libelle, coef: l.coef, effectif: ELEVES,
        rang: 1 + (tirage(`rang|${l.code}${l.sousCode}`) % ELEVES), groupeMatiere: false, idGroupeMatiere: 0, option: 0, sousMatiere: l.sousMatiere,
        saisieAppreciationSSMat: false, professeurs: [{ id: PREMIER_ID + i, nom: l.prof }], appreciations: [], ...valeurs(lignes[i].moyenne, (i % 4) - 0.5),
      })),
    };
  }

  /** Garde les périodes et les réglages de l'établissement, remplace tout le reste. */
  function remplacerNotes(data, aujourdhui) {
    const estCourante = (p) => /^A\d{3}$/.test(p.idPeriode) && !p.annuel && !p.examenBlanc && p.dateDebut && p.dateFin;
    const notes = data.periodes.filter(estCourante).flatMap((p) => creerNotes(p, aujourdhui));
    return {
      ...data, notes,
      periodes: data.periodes.map((p) => ({
        ...p, ensembleMatieres: creerEnsemble(p.ensembleMatieres, notes.filter((n) => n.codePeriode === p.idPeriode), aujourdhui),
      })),
    };
  }

  /* ── Accueil : post-its, agenda et nouveautés ── */

  const enFrancais = (jour) => jour.split("-").reverse().join("/");
  const personne = (civilite, nom, prenom = "") => ({ id: idDe(`personne|${nom}`), civilite, nom, prenom, particule: "", type: "P", role: "P", name: `${civilite} ${nom}`.trim() });

  // [type (couleur du site), auteur, texte]
  const POSTITS = [
    ["alerte", ["Mme", "BERNARD"], "Réunion parents-professeurs jeudi à 18 h, salle polyvalente."],
    ["info", ["M.", "MARTIN"], "Photo de classe mardi prochain à 10 h."],
    ["couleur5", ["Mme", "PETIT"], "Le CDI sera fermé vendredi après-midi."],
  ];
  const listerPostits = (aujourdhui) => POSTITS.map(([type, auteur, texte], i) => ({
    id: idDe(`postit|${i}`), type, contenu: encoder(texte), dateCreation: enFrancais(decaler(aujourdhui, -1 - i)),
    dateDebut: enFrancais(decaler(aujourdhui, -1 - i)), dateFin: enFrancais(decaler(aujourdhui, 7 + i)), cible: [], auteur: personne(...auteur),
  }));

  // [dans combien de jours, début, fin, titre, description, couleur]
  const EVENEMENTS = [
    [3, "13:00", "17:00", "Sortie au musée des sciences", "Départ devant l'établissement.", "#1796b0"],
    [8, "18:00", "19:30", "Réunion d'orientation", "Présentation des spécialités de terminale.", "#9b59b6"],
    [12, "08:00", "10:00", "Devoir commun de mathématiques", "Calculatrice autorisée.", "#e67e22"],
  ];
  const listerEvenements = (aujourdhui) => EVENEMENTS.map(([dans, de, a, libelle, texte, color]) => {
    const jour = decaler(aujourdhui, dans);
    return {
      id: idDe(`evenement|${libelle}`), libelle, text: libelle, description: encoder(`<p>${texte}</p>`), theme: "", color,
      dateDebut: jour, heureDebut: de, dateFin: jour, heureFin: a, dateCreation: aujourdhui, dateFormatee: `${enFrancais(jour)} de ${de} à ${a}`,
      idAuteur: idDe("personne|BERNARD"), typeAuteur: "P", readonly: true, estSupprimable: false, typeEvenement: "", titreEvenement: "",
    };
  });

  /* ── Messagerie ── */

  // [il y a combien de jours, expéditeur, lu, sujet, texte]
  const MESSAGES = [
    [0, ["Mme", "BERNARD"], false, "Sortie au musée des sciences : autorisation à rendre", "Bonjour,<br><br>Merci de rapporter l'autorisation signée avant vendredi.<br><br>Mme Bernard"],
    [1, ["M.", "MARTIN"], false, "Résultats du devoir de mathématiques", "Bonjour à toutes et à tous,<br><br>Les notes sont en ligne. La correction aura lieu au prochain cours."],
    [4, ["Mrs", "SMITH"], true, "Exposé d'anglais : ordre de passage", "Hello,<br><br>Vous trouverez l'ordre de passage affiché en salle L02."],
    [9, ["M.", "ROBERT"], true, "Salle modifiée jeudi", "Bonjour,<br><br>Le cours de jeudi aura lieu au CDI."],
  ];
  const listerMessages = (aujourdhui) => MESSAGES.map(([ilYA, auteur, read, subject, texte], i) => ({
    id: idDe(`message|${i}`), responseId: 0, forwardId: 0, mtype: "received", read, idDossier: -1, idClasseur: 0, transferred: false, answered: false,
    to_cc_cci: "to", brouillon: false, canAnswer: false, subject, content: encoder(`<p>${texte}</p>`), date: `${decaler(aujourdhui, -ilYA)} 17:${30 - i}:00`,
    files: [], from: personne(...auteur), to: [],
  }));

  /** Le fil « Quoi de neuf » de l'accueil. */
  function listerNouveautes(aujourdhui) {
    const [message] = listerMessages(aujourdhui);
    return [
      { date: aujourdhui, typeElement: "Messagerie", idElement: message.id, titre: "Nouveau message", soustitre: message.from.name, contenu: message.subject },
      { date: decaler(aujourdhui, -1), typeElement: "Note", idElement: idDe("nouveaute|note"), titre: "Nouvelle évaluation", soustitre: "MATHEMATIQUES", contenu: "Contrôle" },
      { date: decaler(aujourdhui, -4), typeElement: "VieScolaire", idElement: idDe("nouveaute|vie"), titre: "Vie scolaire", soustitre: "Retard", contenu: "10 minutes" },
    ];
  }

  /* ── QCM ── */

  // [titre, commencé il y a, fini il y a] : en jours, null si pas encore.
  const QCM = [["Les dérivées : entraînement", null, null], ["La Troisième République", 1, null], ["Vocabulary, unit 5", 6, 6]];
  const listerQCM = (aujourdhui) => QCM.map(([titre, debut, fin]) => ({
    idAssociation: idDe(`qcm|${titre}`), idQCM: idDe(`questionnaire|${titre}`), titre,
    debute: debut === null ? "" : `${decaler(aujourdhui, -debut)} 17:00:00`, fini: fin === null ? "" : `${decaler(aujourdhui, -fin)} 17:20:00`,
  }));

  /* ── Vie scolaire ── */

  const listerVie = (aujourdhui) => ({
    absencesRetards: [
      { id: idDe("vie|absence"), typeElement: "Absence", date: decaler(aujourdhui, -12), displayDate: `le ${enFrancais(decaler(aujourdhui, -12))} de 08:00 à 10:00`, libelle: "2 heures", motif: "Rendez-vous médical", justifie: true, typeJustification: "JUS", commentaire: "" },
      { id: idDe("vie|retard"), typeElement: "Retard", date: decaler(aujourdhui, -4), displayDate: `le ${enFrancais(decaler(aujourdhui, -4))} à 08:05`, libelle: "10 min", motif: "", justifie: false, typeJustification: "", commentaire: "" },
    ],
    dispenses: [],
    sanctionsEncouragements: [
      { id: idDe("vie|encouragement"), typeElement: "Encouragement", date: decaler(aujourdhui, -8), motif: "Très bonne participation", libelle: "Félicitations", par: "Mrs SMITH", aFaire: "", dateDeroulement: "", commentaire: "" },
      { id: idDe("vie|punition"), typeElement: "Punition", date: decaler(aujourdhui, -20), motif: "Oubli de matériel", libelle: "Devoir supplémentaire", par: "M. MARTIN", aFaire: "Exercices 4 et 5", dateDeroulement: "", commentaire: "" },
    ],
    parametrage: { justificationEnLigne: false, absenceCommentaire: true, retardCommentaire: true, sanctionsVisible: true, sanctionParQui: true, sanctionDateDeroulement: true, encouragementsVisible: true, affichageTaches: true, afficherRetards: true, displaySanctionsEncouragements: true },
  });

  /** Vrai si ce texte cite un élément de la démo : cours, devoir, note, message… */
  const citeDemo = (texte) => /(^|\D)99\d{7}(\D|$)/.test(texte);

  CD.demoDonnees = { versJour, listerCours, lireJour, listerDevoirs, remplacerNotes, listerPostits, listerEvenements, listerNouveautes, listerMessages, listerQCM, listerVie, citeDemo };
})();
