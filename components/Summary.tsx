"use client";
import { useMemo, useState } from "react";
import type { Item } from "@/lib/types";
import { summary } from "@/lib/uso";
import Photo from "./Photo";

export default function Summary({ items, onOpen, onCombine }: { items: Item[]; onOpen: (i: Item) => void; onCombine: (i: Item) => void }) {
  const [now] = useState(() => Date.now());
  const [more, setMore] = useState(14);
  const s = useMemo(() => summary(items, now), [items, now]);
  if (!items.length) return <p className="text-suave">Cuando agregues prendas verás aquí cuáles usas y cuáles tienes olvidadas.</p>;
  const thumb = (i: Item) => <button key={i.id} onClick={() => onOpen(i)} aria-label={`Editar ${i.name}`}><Photo blob={i.photo} alt="" className="size-16 rounded-xl sm:size-20" /></button>;
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr] lg:gap-12">
      <div className="space-y-8">
        <section>
          <p className="text-3xl font-semibold tabular-nums">{s.recent} de {items.length}</p>
          <p className="mt-1 text-sm text-suave">prendas usadas en los últimos 30 días</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-linea"><div className="h-full rounded-full bg-pino" style={{ width: `${(s.recent / items.length) * 100}%` }} /></div>
        </section>
        <section>
          <h2 className="mb-3 font-medium">Olvidadas hace más de un mes</h2>
          {!s.forgotten.length ? <p className="text-sm text-suave">Ninguna por ahora.</p> : (
            <ul className="space-y-2">{s.forgotten.slice(0, 6).map((i) => (
              <li key={i.id} className="flex items-center gap-3"><Photo blob={i.photo} alt="" className="size-14 rounded-xl" /><span className="mr-auto min-w-0 truncate text-sm">{i.name}</span>
                {i.category !== "Otro" && <button className="btn2" onClick={() => onCombine(i)}>Combinar</button>}</li>
            ))}</ul>
          )}
        </section>
        {s.top.length > 0 && <section>
          <h2 className="mb-3 font-medium">Las que más usas</h2>
          <ul className="flex flex-wrap gap-3">{s.top.map((i) => <li key={i.id} className="text-center text-xs text-suave">{thumb(i)}<span className="block tabular-nums">{i.worn} {i.worn === 1 ? "vez" : "veces"}</span></li>)}</ul>
        </section>}
      </div>
      <section>
        <h2 className="mb-3 font-medium">Lo que usaste</h2>
        {!s.history.length && <p className="text-sm text-suave">Toca «Me lo pongo» en una sugerencia o un outfit y quedará anotado aquí.</p>}
        <ol className="divide-y divide-linea border-y border-linea empty:hidden">{s.history.slice(0, more).map((d) => (
          <li key={d.at} className="py-3"><p className="mb-2 text-sm first-letter:uppercase">{new Date(d.at).toLocaleDateString("es-PE", { weekday: "long", day: "numeric", month: "long" })}</p><div className="flex flex-wrap gap-2">{d.items.map(thumb)}</div></li>
        ))}</ol>
        {s.history.length > more && <button className="btn2 mt-3" onClick={() => setMore(more + 30)}>Ver más días</button>}
      </section>
    </div>
  );
}
