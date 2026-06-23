import { NextRequest, NextResponse } from "next/server";
import { getAllClothes, createClothingItem, initDb } from "@/lib/db";
import { CATEGORIES, type Category } from "@/lib/types";

export async function GET(req: NextRequest) {
  await initDb();
  const category = req.nextUrl.searchParams.get("category") as Category | null;
  const items = await getAllClothes(category ?? undefined);
  return NextResponse.json(items);
}

export async function POST(req: NextRequest) {
  await initDb();
  const { name, category, image_url, color } = await req.json();

  if (!name || !category || !image_url) {
    return NextResponse.json({ error: "Faltan campos requeridos" }, { status: 400 });
  }
  if (!CATEGORIES.includes(category)) {
    return NextResponse.json({ error: "Categoría inválida" }, { status: 400 });
  }

  const item = await createClothingItem(name, category, image_url, color ?? null);
  return NextResponse.json(item, { status: 201 });
}
