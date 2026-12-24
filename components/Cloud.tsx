"use client";
import { useEffect, useState } from "react";
import { conectar, hayCuenta } from "@/lib/nube";
import Modal from "./Modal";

export default function Cloud({ onClose, onDone }: { onClose: () => void; onDone: (ok: boolean) => void }) {
  const [exists, setExists] = useState<boolean | null>(null);
  const [pass, setPass] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { hayCuenta().then(setExists, (e: Error) => setError(e.message)); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pass.length < 8) return setError(`La clave debe tener al menos 8 caracteres. Escribiste ${pass.length}.`);
    if (!exists && pass !== again) return setError("Las dos claves no son iguales.");
    setBusy(true); setError("");
    try { onDone(await conectar(pass, !exists)); } catch (x) { setError((x as Error).message); setPass(""); setAgain(""); setBusy(false); }
  }
  return (
    <Modal title="Guardar en la nube" onClose={onClose}>
      {exists === null ? !error && <p className="text-sm text-suave">Conectando…</p> : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <p className="text-sm text-suave">{exists ? "Escribe la clave de tu closet. Verás aquí las mismas prendas que en tus otros equipos." : "Crea una clave. La usarás una vez en cada equipo para ver las mismas prendas. Anótala: no se puede recuperar."}</p>
          <label className="block text-sm font-medium">Clave (8 caracteres o más)
            <input className="campo mt-1 font-normal" type={show ? "text" : "password"} required minLength={8} maxLength={200} autoComplete={exists ? "current-password" : "new-password"} value={pass} onChange={(e) => setPass(e.target.value)} />
          </label>
          {!exists && <label className="block text-sm font-medium">Repite la clave
            <input className="campo mt-1 font-normal" type={show ? "text" : "password"} required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
          </label>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-pino" checked={show} onChange={(e) => setShow(e.target.checked)} />Mostrar la clave</label>
          {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
          <button className="btn w-full py-3" disabled={busy}>{busy ? "Guardando tus prendas…" : exists ? "Entrar" : "Crear clave y guardar"}</button>
        </form>
      )}
      {exists === null && error && <p role="alert" className="mt-3 text-sm text-alerta">{error}</p>}
    </Modal>
  );
}
