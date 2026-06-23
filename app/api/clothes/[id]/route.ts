import { NextRequest, NextResponse } from "next/server";
import { deleteClothingItem } from "@/lib/db";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const numId = parseInt(id, 10);
  if (isNaN(numId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }
  await deleteClothingItem(numId);
  return new NextResponse(null, { status: 204 });
}
