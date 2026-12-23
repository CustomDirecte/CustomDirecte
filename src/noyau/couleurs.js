/**
 * @fileOverview Calculs sur les couleurs. Aucun accès au site : des codes `#rrggbb` en entrée et en sortie.
 */

CD.couleur = (() => {
  const versRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

  /** [teinte 0-360, saturation 0-100, clarté 0-100] */
  function versHsl(hex) {
    const [r, g, b] = versRgb(hex).map((v) => v / 255);
    const max = Math.max(r, g, b);
    const ecart = max - Math.min(r, g, b);
    const l = max - ecart / 2;
    let h = 0;
    if (ecart) h = max === r ? ((g - b) / ecart + 6) % 6 : max === g ? (b - r) / ecart + 2 : (r - g) / ecart + 4;
    return [h * 60, ecart ? (ecart / (1 - Math.abs(2 * l - 1))) * 100 : 0, l * 100];
  }

  function versHex(h, s, l) {
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const canal = (n) => {
      const k = (n + h / 30) % 12;
      const v = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(v * 255).toString(16).padStart(2, "0");
    };
    return `#${canal(0)}${canal(8)}${canal(4)}`;
  }

  const luminance = (hex) => {
    const [r, g, b] = versRgb(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  /** Rapport de contraste, de 1 à 21. 4,5 suffit pour lire un texte. */
  const contraste = (a, b) => {
    const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (clair + 0.05) / (sombre + 0.05);
  };

  /** Change la clarté, sans toucher à la teinte, jusqu'à ce que `lisible` soit vrai. */
  function ajuster(hex, pas, lisible) {
    let [h, s, l] = versHsl(hex);
    let couleur = hex;
    while (!lisible(couleur) && l > 0 && l < 100) {
      l = Math.min(100, Math.max(0, l + pas));
      couleur = versHex(h, s, l);
    }
    return couleur;
  }

  /** Mélange `part` (0 à 1) de `a` dans `b`. */
  const melanger = (a, b, part) => {
    const [x, y] = [versRgb(a), versRgb(b)];
    return `#${x.map((v, i) => Math.round(v * part + y[i] * (1 - part)).toString(16).padStart(2, "0")).join("")}`;
  };

  /** Blanc ou noir : celui qui se lit le mieux sur ce fond. */
  const encre = (fond) => (contraste("#ffffff", fond) >= contraste("#111827", fond) ? "#ffffff" : "#111827");

  /** "#abc", "ABCDEF"… → "#aabbcc", ou null. */
  function lire(texte) {
    const t = String(texte).trim().replace(/^#/, "").toLowerCase();
    if (/^[0-9a-f]{3}$/.test(t)) return `#${[...t].map((c) => c + c).join("")}`;
    return /^[0-9a-f]{6}$/.test(t) ? `#${t}` : null;
  }

  return { versRgb, versHsl, versHex, contraste, ajuster, melanger, encre, lire };
})();
