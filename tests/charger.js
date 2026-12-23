/** Charge des fichiers de l'extension dans un monde vide, sans navigateur. Renvoie `CD`. */

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SRC = path.join(__dirname, "..", "src");

function charger(fichiers, globales = {}) {
  const monde = vm.createContext({ console: { error() {} }, ...globales });
  for (const f of fichiers) vm.runInContext(fs.readFileSync(path.join(SRC, f), "utf8"), monde, { filename: f });
  return monde.CD;
}

module.exports = { SRC, charger };
