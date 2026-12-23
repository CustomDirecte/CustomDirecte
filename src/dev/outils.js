/** @fileOverview Outils de développement, demandés par le menu de l'icône. Rien ne s'affiche dans la page. */

/** Lignes d'état de la page courante. */
function etatPage() {
  const page = pageCourante(location.pathname);
  const { angular = "en attente", notes, probleme } = JSON.parse(document.documentElement.dataset.cdEtat ?? "{}");
  const lignes = [`Page : ${page}`, `Angular : ${angular}`];
  if (page === "Notes" && notes) {
    lignes.push(`${notes.periode} : ${notes.matieres} matières`);
    lignes.push(`Notes : ${notes.reelles} réelles, ${notes.simulees} simulées`);
  }
  if (page === "Notes" && probleme) lignes.push(`⚠ ${probleme}`);
  // Classe posée par la version du store : les deux extensions tournent en même temps.
  if (document.documentElement.classList.contains("new-menu")) lignes.push("⚠ Désactive la version du store");
  return lignes;
}

chrome.runtime.onMessage.addListener((message, _, repondre) => {
  if (message?.type === "dev-etat") repondre(etatPage());
  else if (message?.type === "dev-structure") repondre(capturerStructure(document.body));
  else if (message?.type === "dev-bienvenue") {
    repondre(true);
    localStorage.removeItem("customdirecte.accueil"); // comme à la première visite
    location.reload();
  } else if (message?.type === "dev-recharger") {
    repondre(true);
    setTimeout(() => location.reload(), 1000); // le temps que l'extension relise ses fichiers
  }
});
