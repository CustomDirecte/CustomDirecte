/**
 * @fileOverview État de l'extension et erreurs. Une erreur se signale, elle n'arrête jamais le reste.
 */

/** Écrit une erreur dans la console, sans interrompre l'extension. */
CD.signaler = (erreur) => console.error("[CustomDirecte]", erreur);

/** État lu par le menu de l'icône, qui tourne dans un monde JavaScript séparé. */
CD.etat = { problemes: [] };
CD.publier = (changements) => {
  Object.assign(CD.etat, changements);
  document.documentElement.dataset.cdEtat = JSON.stringify(CD.etat);
};

/**
 * Note qu'une fonction de l'extension est en pause : le site garde son comportement d'origine.
 * @param {string} quoi - En mots d'élève, pour le menu de l'icône : "Emploi du temps".
 */
CD.mettreEnPause = (quoi, erreur) => {
  CD.signaler(erreur);
  if (!CD.etat.problemes.includes(quoi)) CD.publier({ problemes: [...CD.etat.problemes, quoi] });
};
