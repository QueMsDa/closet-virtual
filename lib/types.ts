export const CATEGORIES = ["Remeras", "Camisas", "Buzos", "Pantalones", "Shorts", "Vestidos", "Abrigos", "Zapatos", "Accesorios", "Otro"] as const;
export type Category = (typeof CATEGORIES)[number];

export const OCCASIONS = ["Casual", "Trabajo", "Fiesta", "Deporte"] as const;
export type Occasion = (typeof OCCASIONS)[number];

/** 1 = fresca, 2 = intermedia, 3 = abrigada */
export type Warmth = 1 | 2 | 3;

const WARMTH: Partial<Record<Category, Warmth>> = { Remeras: 1, Shorts: 1, Vestidos: 1, Buzos: 3, Abrigos: 3 };
export const defaultWarmth = (c: Category): Warmth => WARMTH[c] ?? 2;

const SINGULAR: Record<Category, string> = { Remeras: "Remera", Camisas: "Camisa", Buzos: "Buzo", Pantalones: "Pantalón", Shorts: "Short", Vestidos: "Vestido", Abrigos: "Abrigo", Zapatos: "Zapatos", Accesorios: "Accesorio", Otro: "Prenda" };
export const autoName = (c: Category, color: string) => `${SINGULAR[c]} color ${color.toLowerCase()}`;

export interface Item {
  id: string;
  name: string;
  category: Category;
  color: string;
  warmth: Warmth;
  occasions: Occasion[];
  photo: Blob;
  favorite: boolean;
  /** En lavado: no se sugiere hasta que vuelva. */
  washing?: boolean;
  worn: number;
  lastWorn: number | null;
  /** Fechas de cada uso. */
  usos?: number[];
  createdAt: number;
  /** Corrección a mano para el avatar; viaja con la prenda a los demás equipos. */
  ajuste?: { ancho: number; largo: number; y: number; giro?: number } | null;
}

export interface Outfit {
  id: string;
  name: string;
  itemIds: string[];
  createdAt: number;
}

export interface DayWeather { min: number; max: number; rain: number }
export interface Weather { place: string; at: number; days: DayWeather[]; firstDate: string }
