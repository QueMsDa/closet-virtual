"use client";
import { useEffect, useState } from "react";
import { conectar, hayCuenta } from "@/lib/nube";
import Modal from "./Modal";

export default function Cloud({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [exists, setExists] = useState<boolean | null>(null);
  const [pass, setPass] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { hayCuenta().then(setExists, (e: Error) => setError(e.message)); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!exists && pass !== again) return setError("Las dos claves no son iguales.");
    setBusy(true); setError("");
    try { await conectar(pass, !exists); onDone(); } catch (x) { setError((x as Error).message); setPass(""); setAgain(""); setBusy(false); }
  }
  return (
    <Modal title="Guardar en la nube" onClose={onClose}>
      {exists === null ? !error && <p className="text-sm text-suave">Conectando…</p> : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-suave">{exists ? "Escribe la clave de tu closet. Verás aquí las mismas prendas que en tus otros equipos." : "Crea una clave. La usarás una vez en cada equipo para ver las mismas prendas. Anótala: no se puede recuperar."}</p>
          <label className="block text-sm font-medium">Clave
            <input className="campo mt-1 font-normal" type="password" required minLength={8} maxLength={200} autoComplete={exists ? "current-password" : "new-password"} value={pass} onChange={(e) => setPass(e.target.value)} />
          </label>
          {!exists && <label className="block text-sm font-medium">Repite la clave
            <input className="campo mt-1 font-normal" type="password" required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
          </label>}
          <button className="btn w-full py-3" disabled={busy}>{busy ? "Guardando tus prendas…" : exists ? "Entrar" : "Crear clave y guardar"}</button>
        </form>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </Modal>
  );
}
