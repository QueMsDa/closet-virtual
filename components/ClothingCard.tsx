"use client";
import Image from "next/image";
import { Trash2 } from "lucide-react";
import type { ClothingItem } from "@/lib/types";

interface Props {
  item: ClothingItem;
  onDelete: (id: number) => void;
}

export default function ClothingCard({ item, onDelete }: Props) {
  return (
    <div className="relative group rounded-2xl overflow-hidden bg-gray-100 aspect-square shadow-sm">
      <Image
        src={item.image_url}
        alt={item.name}
        fill
        className="object-cover"
        sizes="(max-width: 768px) 50vw, 33vw"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
      <div className="absolute bottom-0 left-0 right-0 p-3 translate-y-full group-hover:translate-y-0 transition-transform">
        <p className="text-white text-sm font-medium truncate">{item.name}</p>
        <p className="text-white/70 text-xs">{item.category}</p>
      </div>
      <button
        onClick={() => onDelete(item.id)}
        className="absolute top-2 right-2 p-1.5 bg-white/90 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-100"
        aria-label="Eliminar"
      >
        <Trash2 size={14} className="text-red-500" />
      </button>
      <div className="absolute top-2 left-2">
        <span className="px-2 py-0.5 bg-white/90 rounded-full text-xs font-medium text-gray-700">
          {item.category}
        </span>
      </div>
    </div>
  );
}
