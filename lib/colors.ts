export const COLORS: Record<string, { rgb: [number, number, number]; neutral: boolean }> = {
  Negro: { rgb: [28, 28, 30], neutral: true },
  Blanco: { rgb: [245, 245, 242], neutral: true },
  Gris: { rgb: [140, 142, 146], neutral: true },
  Beige: { rgb: [214, 196, 166], neutral: true },
  Marrón: { rgb: [110, 74, 48], neutral: true },
  "Azul marino": { rgb: [32, 44, 78], neutral: true },
  Azul: { rgb: [60, 110, 190], neutral: false },
  Celeste: { rgb: [150, 195, 230], neutral: false },
  Verde: { rgb: [62, 125, 78], neutral: false },
  Amarillo: { rgb: [235, 195, 60], neutral: false },
  Naranja: { rgb: [225, 125, 50], neutral: false },
  Rojo: { rgb: [185, 40, 45], neutral: false },
  Rosa: { rgb: [230, 150, 175], neutral: false },
  Morado: { rgb: [115, 75, 150], neutral: false },
};
export const COLOR_NAMES = Object.keys(COLORS);

export function nearestColor(r: number, g: number, b: number): string {
  let best = "Gris", d = Infinity;
  for (const [name, { rgb }] of Object.entries(COLORS)) {
    const m = (r + rgb[0]) / 2, dr = r - rgb[0], dg = g - rgb[1], db = b - rgb[2];
    const x = (2 + m / 256) * dr * dr + 4 * dg * dg + (2 + (255 - m) / 256) * db * db;
    if (x < d) { d = x; best = name; }
  }
  return best;
}

const GOOD = new Set(["Azul|Celeste", "Celeste|Rosa", "Amarillo|Azul", "Azul|Naranja", "Azul|Rojo", "Amarillo|Verde", "Morado|Rosa"]);

/** 0 a 1: qué tan bien combinan dos colores. */
export function harmony(a: string, b: string): number {
  const x = COLORS[a], y = COLORS[b];
  if (!x || !y) return 0.6;
  if (a === b) return x.neutral ? 0.75 : 0.5;
  if (x.neutral && y.neutral) return 0.9;
  if (x.neutral || y.neutral) return 1;
  return GOOD.has([a, b].sort().join("|")) ? 0.8 : 0.25;
}
