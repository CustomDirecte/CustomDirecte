/** Date simulée de la version de développement. */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { SRC } = require("./charger.js");

const JOUR = 86_400_000;
const code = fs.readFileSync(path.join(SRC, "demo/date.js"), "utf8");

/** Une page dont la mémoire contient ce décalage. */
function page(decalage) {
  const monde = vm.createContext({ localStorage: { getItem: () => decalage } });
  vm.runInContext(`var window = globalThis;\n${code}`, monde);
  return (expression) => vm.runInContext(expression, monde);
}

test("seul « maintenant » est déplacé, les dates écrites ne changent pas", () => {
  const lire = page(String(30 * JOUR));
  for (const maintenant of ["Date.now()", "new Date().getTime()", "Date.parse(Date())"]) {
    assert.ok(Math.abs(lire(maintenant) - Date.now() - 30 * JOUR) < 2000, maintenant);
  }
  assert.equal(lire("new Date(0).getTime()"), 0);
  assert.equal(lire("new Date(2027, 0, 5).getDate()"), 5);
  assert.equal(lire("Date.UTC(1970, 0, 2)"), JOUR);
  assert.ok(lire("new Date() instanceof Date && new (class extends Date {})(0).getTime() === 0"));
});

test("sans date choisie, rien ne change", () => {
  const lire = page(null);
  assert.ok(lire("Date.toString().includes('native code') && Math.abs(Date.now() - new Date()) < 2000"));
});
