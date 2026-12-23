/**
 * @fileOverview Barre d'outils des notes, à droite du choix de la période, et mode discret.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer } = CD;

  const appliquerFlou = (flou) => document.documentElement.classList.toggle("cd-flou", flou);
  CD.module({
    id: "discret",
    groupe: "notes",
    nom: "Mode discret",
    description: "Floute tes notes et tes moyennes quand quelqu'un regarde ton écran. Survole une valeur pour la lire.",
    defaut: false,
    demarrer: () => appliquerFlou(true),
    changer: () => { appliquerFlou(CD.actif("discret")); CD.site.notes.actualiser(); },
  });

  function creerBarre() {
    const interrupteur = creer("input", { type: "checkbox", id: "cd-simulations", className: "cd-interrupteur", attributs: { role: "switch" } });
    interrupteur.addEventListener("change", () => CD.activerSimulations(interrupteur.checked));
    const flou = CD.creerBoutonIcone("eye-off", "Flouter les notes", () => {
      appliquerFlou(!document.documentElement.classList.contains("cd-flou"));
      decorerPeriodes();
    }, "cd-outil-flou");
    const bac = CD.creerAction("Calculateur du bac", () => CD.ouvrirBac(), "btn-sm btn-outline-primary cd-outil-bac");
    bac.prepend(CD.icone("graduation-cap"));
    return creer("div", { className: "cd-barre" },
      creer("label", { className: "cd-outil-simulations" }, interrupteur, creer("span")),
      CD.creerBoutonIcone("plus", "Ajouter une matière simulée", CD.demanderMatiere, "cd-outil-matiere"),
      CD.creerBoutonIcone("eraser", "Effacer toutes les simulations", CD.demanderEffacement, "cd-outil-effacer"),
      flou,
      creer("div", { className: "cd-outils-fin" }, bac, CD.creerBoutonIcone("settings-2", "Réglages des notes", () => CD.ouvrirReglages("notes"))));
  }

  function decorerPeriodes() {
    const periodes = CD.site.element("choixPeriode");
    if (!periodes) return;
    let barre = periodes.parentElement.querySelector(":scope > .cd-barre");
    if (!barre) periodes.after(barre = creerBarre());
    const simulateur = CD.actif("simulateur");
    const { actives, nombre } = CD.lireSimulations();
    barre.querySelector(".cd-outil-simulations").hidden = !simulateur;
    barre.querySelector("#cd-simulations").checked = actives;
    barre.querySelector(".cd-outil-simulations span").textContent = nombre ? `Simulations (${nombre})` : "Simulations";
    barre.querySelector(".cd-outil-matiere").hidden = !actives;
    barre.querySelector(".cd-outil-effacer").hidden = !simulateur || !nombre;
    barre.querySelector(".cd-outil-bac").hidden = !CD.actif("bac");
    const flou = barre.querySelector(".cd-outil-flou");
    flou.hidden = !CD.actif("discret");
    flou.ariaPressed = String(document.documentElement.classList.contains("cd-flou"));
  }

  CD.site.notes.surAffichage("page", decorerPeriodes);
})();
