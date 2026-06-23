"use client";
import { useState, useEffect, useCallback } from "react";
import { Plus, Shirt } from "lucide-react";
import CategoryFilter from "@/components/CategoryFilter";
import ClothingCard from "@/components/ClothingCard";
import UploadModal from "@/components/UploadModal";
import type { ClothingItem, Category } from "@/lib/types";

export default function HomePage() {
  const [items, setItems] = useState<ClothingItem[]>([]);
  const [category, setCategory] = useState<Category | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    const url = category ? `/api/clothes?category=${encodeURIComponent(category)}` : "/api/clothes";
    const res = await fetch(url);
    const data = await res.json();
    setItems(data);
    setLoading(false);
  }, [category]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  async function handleDelete(id: number) {
    await fetch(`/api/clothes/${id}`, { method: "DELETE" });
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-10 bg-white/80 backdrop-blur border-b border-gray-100 px-4 py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shirt size={22} className="text-gray-800" />
            <h1 className="text-lg font-semibold text-gray-900">Mi Closet</h1>
          </div>
          <button
            onClick={() => setShowUpload(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-gray-900 text-white rounded-full text-sm font-medium hover:bg-gray-700 transition-colors"
          >
            <Plus size={16} />
            Agregar
          </button>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 pt-4 pb-6">
        <CategoryFilter selected={category} onChange={setCategory} />

        <div className="mt-4">
          {loading ? (
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="aspect-square rounded-2xl bg-gray-200 animate-pulse" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <Shirt size={48} className="text-gray-200 mb-3" />
              <p className="text-gray-400 text-sm">
                {category ? `No tenés prendas en "${category}"` : "Tu closet está vacío"}
              </p>
              <button
                onClick={() => setShowUpload(true)}
                className="mt-4 px-5 py-2 bg-gray-900 text-white rounded-full text-sm font-medium hover:bg-gray-700 transition-colors"
              >
                Agregar primera prenda
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {items.map((item) => (
                <ClothingCard key={item.id} item={item} onDelete={handleDelete} />
              ))}
            </div>
          )}
        </div>
      </div>

      {showUpload && (
        <UploadModal
          onClose={() => setShowUpload(false)}
          onSuccess={fetchItems}
        />
      )}
    </main>
  );
}
