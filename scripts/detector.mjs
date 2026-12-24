// Copia el motor del detector a public/detector. Se carga solo al quitar el primer fondo.
import { copyFileSync } from "node:fs";
const D = "node_modules/onnxruntime-web/dist/";
// El .mjs se publica como .js para que cualquier servidor lo entregue con el tipo correcto.
for (const [a, b] of [["ort.wasm.min.js", "ort.js"], ["ort-wasm-simd-threaded.mjs", "ort-wasm.js"], ["ort-wasm-simd-threaded.wasm", "ort.wasm"]]) copyFileSync(D + a, "public/detector/" + b);
