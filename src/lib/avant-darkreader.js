/**
 * @fileOverview Dark Reader cherche `chrome.runtime` et le crée s'il manque, ce qui arrive sur Firefox.
 * EcoleDirecte croirait alors tourner dans Chrome. Ici, Dark Reader trouve `chrome`, mais `window.chrome` reste vide.
 * La bibliothèque elle-même reste le fichier officiel, sans retouche.
 */

const chrome = window.chrome ?? { runtime: {} };
if (!window.chrome) Object.defineProperty(window, "chrome", { configurable: true, get: () => undefined, set() {} });
