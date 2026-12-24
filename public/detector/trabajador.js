/* Detecta la prenda en este mismo equipo, en segundo plano para no trabar la pantalla. */
importScripts("/detector/ort.js");
const N = 320;
let sesion;
async function bajar(u) { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.arrayBuffer(); }
async function abrir() {
  const [motor, modelo] = await Promise.all([bajar("/detector/ort.wasm"), bajar("/detector/u2netp.onnx")]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { mjs: "/detector/ort-wasm.js" };
  ort.env.wasm.wasmBinary = motor;
  return ort.InferenceSession.create(modelo, { executionProviders: ["wasm"] });
}
self.onmessage = async ({ data: { id, px } }) => {
  try {
    const s = await (sesion ??= abrir()), t = new Float32Array(3 * N * N);
    let max = 1;
    for (let i = 0; i < px.length; i += 4) max = Math.max(max, px[i], px[i + 1], px[i + 2]);
    [[0.485, 0.229], [0.456, 0.224], [0.406, 0.225]].forEach(([m, d], c) => { for (let i = 0; i < N * N; i++) t[c * N * N + i] = (px[i * 4 + c] / max - m) / d; });
    const sale = (await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", t, [1, 3, N, N]) }))[s.outputNames[0]].data;
    let a = Infinity, b = -Infinity;
    for (const v of sale) { if (v < a) a = v; if (v > b) b = v; }
    const forma = Float32Array.from(sale, (v) => (v - a) / (b - a || 1));
    self.postMessage({ id, forma }, [forma.buffer]);
  } catch (e) { sesion = undefined; self.postMessage({ id, error: String(e) }); }
};
