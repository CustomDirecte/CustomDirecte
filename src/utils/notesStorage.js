log.script("UTILS/NOTESSTORAGE.JS");

/**
 * @fileOverview Wrappers localStorage pour la persistance des notes custom.
 * Toutes les clés sont préfixées pour éviter les collisions avec le site.
 * @author Bastian NOEL
 */

/* eslint-disable no-implicit-globals */

// Clé locale stable (FNV-1a) pour ne pas recopier le titre, la note
// d’origine ou le chemin du profil en clair dans les clés de simulation.
function simulationId(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Un même navigateur peut afficher plusieurs enfants et plusieurs trimestres.
 * Les anciennes clés sans contexte restent intactes sur l'ancienne interface.
 * Le portail réutilise les identifiants de période à chaque rentrée.
 */
function getSimulationPrefix() {
  const period = document.querySelector("ed-une-periode");
  if (!period && !document.querySelector(".encart-notes")) return "";
  const periodId = period?.closest('[id^="periode"]')?.id ?? "";
  const archive = document.querySelector("ed-alerte-archive")?.textContent.match(/20\d{2}/)?.[0];
  const now = new Date();
  const year = archive ?? now.getFullYear() - (now.getMonth() < 7 ? 1 : 0);
  return `customdirecte:simulation:${simulationId(location.pathname)}:${year}:${periodId}:`;
}

function getSimulationKeys(type) {
  const prefix = getSimulationPrefix() + type;
  return Object.keys(localStorage).filter((key) => key.startsWith(prefix));
}

function removeCustomNotes(subjectName) {
  localStorage.removeItem(getSimulationPrefix() + "customNotes_" + subjectName);
}

/**
 * Récupère les notes custom d'une matière depuis le localStorage.
 * @param {string} subjectName - Nom de la matière.
 * @returns {Array<{note: number, sur: number, coef: number}>}
 */
function getCustomNotes(subjectName) {
  try {
    return JSON.parse(localStorage.getItem(getSimulationPrefix() + "customNotes_" + subjectName) || "[]");
  } catch {
    return [];
  }
}

/**
 * Sauvegarde les notes custom d'une matière dans le localStorage.
 * @param {string} subjectName - Nom de la matière.
 * @param {Array<{note: number, sur: number, coef: number}>} notes
 */
function saveCustomNotes(subjectName, notes) {
  localStorage.setItem(getSimulationPrefix() + "customNotes_" + subjectName, JSON.stringify(notes));
}

/**
 * Récupère la liste des matières custom depuis le localStorage.
 * @returns {Array<{name: string, coef: number}>}
 */
function getCustomSubjects() {
  try {
    return JSON.parse(localStorage.getItem(getSimulationPrefix() + "customSubjects") || "[]");
  } catch {
    return [];
  }
}

/**
 * Sauvegarde la liste des matières custom dans le localStorage.
 * @param {Array<{name: string, coef: number}>} subjects
 */
function saveCustomSubjects(subjects) {
  localStorage.setItem(getSimulationPrefix() + "customSubjects", JSON.stringify(subjects));
}

/**
 * Récupère les notes modifiées d'une matière depuis le localStorage.
 * @param {string} subjectName - Nom de la matière.
 * @returns {Object.<string, {note: number, sur: number, coef: number}>}
 */
function getModifiedNotes(subjectName) {
  try {
    return JSON.parse(localStorage.getItem(getSimulationPrefix() + "modifiedNotes_" + subjectName) || "{}");
  } catch {
    return {};
  }
}

/**
 * Sauvegarde les notes modifiées d'une matière dans le localStorage.
 * @param {string} subjectName - Nom de la matière.
 * @param {Object.<string, {note: number, sur: number, coef: number}>} mods
 */
function saveModifiedNotes(subjectName, mods) {
  localStorage.setItem(getSimulationPrefix() + "modifiedNotes_" + subjectName, JSON.stringify(mods));
}
