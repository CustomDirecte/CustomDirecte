/**
 * @fileOverview Messagerie au doigt : glisser un message à gauche pour l'archiver, à droite pour le marquer lu ou
 * non lu ; appui long pour en choisir plusieurs.
 *
 * On passe par la case à cocher et les boutons de la page : le site fait l'action comme d'habitude.
 */

(() => {
  if (!CD.extensionActive || !CD.appli) return;

  const SEUIL = 90;
  const ligneDe = (e) => (CD.appli.estTelephone() ? e.target.closest?.("ed-messagerie ed-vs-message .un-message") : null);
  const caseDe = (ligne) => ligne.querySelector("input.form-check-input[type=checkbox]");
  const cochees = () => [...document.querySelectorAll("ed-vs-message input[type=checkbox]:checked")];

  /** Bouton de la barre « sélection » de la page, reconnu à son nom. */
  function bouton(motif) {
    return [...document.querySelectorAll("ed-messagerie .messagerie-selection button")]
      .find((b) => motif.test(`${b.ariaLabel ?? ""} ${b.title ?? ""} ${b.textContent}`.trim()));
  }

  /** Coche ce message seul, puis appuie sur le bouton voulu. */
  async function agir(ligne, motif) {
    const saisie = caseDe(ligne);
    if (!saisie) return;
    cochees().filter((c) => c !== saisie).forEach((c) => c.click());
    if (!saisie.checked) saisie.click();
    const trouve = await CD.site.guetter(() => bouton(motif));
    if (trouve) trouve.click();
    else if (saisie.checked) saisie.click(); // action impossible ici : on rend la liste comme avant
  }

  function actions(ligne) {
    const archive = Boolean(bouton(/d[ée]sarchiver/i)) || /archiv/i.test(document.querySelector("ed-messagerie .messagerie-dossier.actif")?.textContent ?? "");
    const nonLu = ligne.classList.contains("unread");
    return {
      gauche: archive ? { texte: "Désarchiver", motif: /d[ée]sarchiver/i } : { texte: "Archiver", motif: /^\s*archiver/i },
      droite: nonLu ? { texte: "Lu", motif: /marquer( comme)? lu\b/i } : { texte: "Non lu", motif: /non lu/i },
    };
  }

  let geste = null; // { ligne, x, y, dx, glisse, long }

  const oublier = () => {
    if (!geste) return;
    clearTimeout(geste.long);
    const { ligne } = geste;
    ligne.style.transform = "";
    ligne.classList.remove("cd-m-glissee");
    ligne.parentElement.removeAttribute("data-cd-geste");
    geste = null;
  };

  document.addEventListener("touchstart", (e) => {
    const ligne = ligneDe(e);
    if (!ligne || !caseDe(ligne) || e.touches.length > 1) return;
    geste = { ligne, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, glisse: false };
    geste.long = setTimeout(() => {
      if (!geste || geste.glisse) return;
      geste.longFait = true;
      caseDe(geste.ligne).click();
    }, 500);
  }, { passive: true });

  document.addEventListener("touchmove", (e) => {
    if (!geste) return;
    const dx = e.touches[0].clientX - geste.x;
    const dy = e.touches[0].clientY - geste.y;
    if (!geste.glisse) {
      if (Math.abs(dy) > 10) { clearTimeout(geste.long); geste = null; return; }
      if (Math.abs(dx) < 14) return;
      clearTimeout(geste.long);
      geste.glisse = true;
      geste.actions = actions(geste.ligne);
      geste.ligne.classList.add("cd-m-glissee");
    }
    geste.dx = dx;
    geste.ligne.style.transform = `translateX(${dx}px)`;
    const sens = dx < 0 ? "gauche" : "droite";
    geste.ligne.parentElement.dataset.cdGeste = `${sens}${Math.abs(dx) > SEUIL ? " pret" : ""}`;
    geste.ligne.parentElement.dataset.cdTexte = geste.actions[sens].texte;
  }, { passive: true });

  document.addEventListener("touchend", (e) => {
    if (!geste) return;
    const { ligne, dx, glisse, longFait } = geste;
    const action = glisse && Math.abs(dx) > SEUIL ? geste.actions[dx < 0 ? "gauche" : "droite"] : null;
    oublier();
    // Ni un glissement ni un appui long n'ouvrent le message.
    if (glisse || longFait) e.preventDefault();
    if (action) agir(ligne, action.motif).catch(CD.signaler);
  }, { passive: false });
  document.addEventListener("touchcancel", oublier, { passive: true });
  // Le menu du navigateur ne doit pas couvrir l'appui long.
  document.addEventListener("contextmenu", (e) => { if (ligneDe(e)) e.preventDefault(); });

  /* ── Sélection ── */

  /** Les cases n'apparaissent qu'une fois un message choisi. */
  CD.appli.messages = {
    actualiser() {
      const page = document.querySelector("ed-messagerie");
      if (!page) return;
      page.classList.toggle("cd-m-selection", cochees().length > 0);
    },
  };
  document.addEventListener("change", (e) => { if (e.target.closest?.("ed-messagerie")) CD.appli.messages.actualiser(); });
})();
