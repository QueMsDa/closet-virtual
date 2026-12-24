export const CATEGORIES = ["Remeras", "Camisas", "Buzos", "Pantalones", "Shorts", "Vestidos", "Abrigos", "Zapatos", "Accesorios", "Otro"] as const;
export type Category = (typeof CATEGORIES)[number];

export const OCCASIONS = ["Casual", "Trabajo", "Fiesta", "Deporte"] as const;
export type Occasion = (typeof OCCASIONS)[number];

/** 1 = fresca, 2 = intermedia, 3 = abrigada */
export type Warmth = 1 | 2 | 3;

export interface Item {
  id: string;
  name: string;
  category: Category;
  color: string;
  warmth: Warmth;
  occasions: Occasion[];
  photo: Blob;
  favorite: boolean;
  worn: number;
  lastWorn: number | null;
  createdAt: number;
}

export interface Outfit {
  id: string;
  name: string;
  itemIds: string[];
  createdAt: number;
}

export interface DayWeather { min: number; max: number; rain: number }
export interface Weather { place: string; at: number; days: DayWeather[]; firstDate: string }
