/** @fileOverview Écrit une archive zip, sans dépendance. Mêmes fichiers, même archive : la date est fixe. */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const DATE = ((2026 - 1980) << 9) | (1 << 5) | 1; // 1er janvier 2026, au format zip
const UTF8 = 0x0800;
const COMPRESSE = 8;

/** @param {string} dossier @param {string} archive */
function zipper(dossier, archive) {
  const fichiers = fs.readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => path.relative(dossier, path.join(f.parentPath, f.name)).replaceAll("\\", "/")).sort();
  const contenus = [];
  const sommaire = [];
  let position = 0;
  for (const fichier of fichiers) {
    const brut = fs.readFileSync(path.join(dossier, fichier));
    const donnees = zlib.deflateRawSync(brut, { level: 9 });
    const nom = Buffer.from(fichier);
    // Partie commune aux deux en-têtes : version, options, méthode, heure, date, contrôle, tailles, longueurs.
    const commun = Buffer.alloc(26);
    [20, UTF8, COMPRESSE, 0, DATE].forEach((n, i) => commun.writeUInt16LE(n, i * 2));
    [zlib.crc32(brut), donnees.length, brut.length].forEach((n, i) => commun.writeUInt32LE(n, 10 + i * 4));
    commun.writeUInt16LE(nom.length, 22);
    const entree = Buffer.concat([Buffer.from("PK\x03\x04"), commun, nom, donnees]);
    const fin = Buffer.alloc(14);
    fin.writeUInt32LE(position, 10);
    sommaire.push(Buffer.from("PK\x01\x02\x14\x00"), commun, fin, nom);
    contenus.push(entree);
    position += entree.length;
  }
  const table = Buffer.concat(sommaire);
  const fin = Buffer.alloc(22);
  fin.write("PK\x05\x06", "latin1");
  fin.writeUInt16LE(fichiers.length, 8);
  fin.writeUInt16LE(fichiers.length, 10);
  fin.writeUInt32LE(table.length, 12);
  fin.writeUInt32LE(position, 16);
  fs.writeFileSync(archive, Buffer.concat([...contenus, table, fin]));
}

module.exports = { zipper };
