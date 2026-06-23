export type Category =
  | "Remeras"
  | "Pantalones"
  | "Vestidos"
  | "Abrigos"
  | "Zapatos"
  | "Accesorios"
  | "Shorts"
  | "Otro";

export const CATEGORIES: Category[] = [
  "Remeras",
  "Pantalones",
  "Vestidos",
  "Abrigos",
  "Zapatos",
  "Accesorios",
  "Shorts",
  "Otro",
];

export interface ClothingItem {
  id: number;
  name: string;
  category: Category;
  image_url: string;
  color: string | null;
  created_at: string;
}
