/**
 * @fileOverview Formulaires du simulateur : note, matière, effacement.
 */

(() => {
  if (!CD.extensionActive) return;

  /** Tous les champs d'une note. Sans `note` : ceux d'une nouvelle note. */
  function champsNote(note = { titre: "Note simulée", date: CD.dateParDefaut(), coef: 1 }) {
    const { dateDebut, dateFin } = CD.site.notes.periode();
    // Le site classe certaines périodes par date : la note doit rester dans celle affichée.
    const date = { min: dateDebut, max: dateFin };
    if (note.date && (note.date < dateDebut || note.date > dateFin)) date.min = date.max = "";
    const nombre = (v) => CD.nombre(v) ?? "";
    return [
      { nom: "valeur", libelle: "Note", colonnes: 4, min: 0, limite: "sur", value: nombre(note.valeur) },
      { nom: "sur", libelle: "Sur", colonnes: 4, min: 1, value: nombre(note.sur) || 20 }, // 0 pour une note en lettres
      { nom: "coef", libelle: "Coefficient", colonnes: 4, min: 0, value: note.coef },
      { nom: "titre", libelle: "Titre", type: "text", colonnes: 8, facultatif: true, value: note.titre },
      { nom: "date", libelle: "Date", type: "date", colonnes: 4, ...date, facultatif: !note.date, value: note.date },
      { nom: "type", libelle: "Type de devoir", type: "text", avance: true, facultatif: true, value: note.type ?? "" },
      { nom: "moyenneClasse", libelle: "Moyenne classe", colonnes: 4, min: 0, limite: "sur", avance: true, facultatif: true, value: nombre(note.moyenneClasse) },
      { nom: "minClasse", libelle: "Min classe", colonnes: 4, min: 0, limite: "sur", avance: true, facultatif: true, value: nombre(note.minClasse) },
      { nom: "maxClasse", libelle: "Max classe", colonnes: 4, min: 0, limite: "sur", avance: true, facultatif: true, value: nombre(note.maxClasse) },
      { nom: "commentaire", libelle: "Commentaire", type: "textarea", avance: true, facultatif: true, value: note.commentaire ?? "" },
      { nom: "nonSignificatif", libelle: "Non significative (ne compte pas dans la moyenne)", type: "checkbox", avance: true, checked: Boolean(note.nonSignificatif) },
    ];
  }

  CD.demanderNote = (matiere) => CD.ouvrirModale({
    titre: `Simuler une note : ${matiere.nom}`,
    champs: champsNote(),
    bouton: "Ajouter",
    valider: (note) => CD.ajouterNote(matiere.cle, note),
  });

  CD.demanderModification = (note) => CD.ouvrirModale({
    titre: note.id < 0 ? "Modifier la note simulée" : `Simuler une autre note : ${note.titre}`,
    champs: champsNote(note),
    bouton: "Enregistrer",
    valider: ({ date, ...champs }) => CD.modifierNote(note.id, date ? { ...champs, date } : champs),
    autre: note.simulee
      ? { texte: note.id < 0 ? "Supprimer" : "Rétablir la vraie note", action: () => CD.retirerNote(note.id) }
      : undefined,
  });

  CD.demanderMatiere = () => CD.ouvrirModale({
    titre: "Ajouter une matière simulée",
    champs: [
      { nom: "nom", libelle: "Nom", type: "text", colonnes: 8, maxLength: 60 },
      { nom: "coef", libelle: "Coefficient", colonnes: 4, min: 0, value: 1 },
    ],
    bouton: "Ajouter",
    valider: (matiere) => CD.ajouterMatiere(matiere),
  });

  CD.demanderEffacement = () => CD.confirmer({
    titre: "Effacer les simulations ?",
    texte: "Notes, matières et coefficients simulés seront supprimés dans toutes les périodes. Tes vraies notes ne changent pas.",
    bouton: "Effacer",
    action: CD.effacerSimulations,
  });
})();
