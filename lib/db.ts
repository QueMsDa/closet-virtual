import { sql } from "@vercel/postgres";
import type { ClothingItem, Category } from "./types";

export async function initDb() {
  await sql`
    CREATE TABLE IF NOT EXISTS clothing_items (
      id        SERIAL PRIMARY KEY,
      name      VARCHAR(255)  NOT NULL,
      category  VARCHAR(100)  NOT NULL,
      image_url TEXT          NOT NULL,
      color     VARCHAR(100),
      created_at TIMESTAMPTZ  DEFAULT NOW()
    )
  `;
}

export async function getAllClothes(category?: Category): Promise<ClothingItem[]> {
  if (category) {
    const { rows } = await sql<ClothingItem>`
      SELECT * FROM clothing_items
      WHERE category = ${category}
      ORDER BY created_at DESC
    `;
    return rows;
  }
  const { rows } = await sql<ClothingItem>`
    SELECT * FROM clothing_items ORDER BY created_at DESC
  `;
  return rows;
}

export async function createClothingItem(
  name: string,
  category: Category,
  image_url: string,
  color: string | null
): Promise<ClothingItem> {
  const { rows } = await sql<ClothingItem>`
    INSERT INTO clothing_items (name, category, image_url, color)
    VALUES (${name}, ${category}, ${image_url}, ${color})
    RETURNING *
  `;
  return rows[0];
}

export async function deleteClothingItem(id: number): Promise<void> {
  await sql`DELETE FROM clothing_items WHERE id = ${id}`;
}
