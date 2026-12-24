// CONSULTOR DE STOCK — el que "mira" las fotos (24/12/2026). El mismo código lee las del catálogo
// (en la compu, ver fotos.js) y la que saca la persona (en su celu): tienen que coincidir.
// En el celu corre aparte de la pantalla (Worker), y la foto no sale del teléfono.
import * as ort from './ort.wasm.min.mjs';
const N = 224, PESO = 93973443, CAJA = 'consultor-modelo-1';
const lienzo = (w, h) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };
// Un pedazo de la foto, girado, en el centro de un cuadrado blanco
function cuadro(src, sx, sy, sw, sh, giro) {
  const [c, x] = lienzo(N, N), k = N / Math.max(sw, sh) * .94;
  x.fillStyle = '#fff'; x.fillRect(0, 0, N, N); x.imageSmoothingQuality = 'high';
  x.translate(N / 2, N / 2); x.rotate(giro * Math.PI / 180); x.scale(k, k); x.drawImage(src, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
  return c;
}
// Foto de catálogo: le saca el margen blanco
export function producto(b) {
  const w = b.width, h = b.height, [c, x] = lienzo(w, h); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(b, 0, 0);
  const d = x.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) { const p = (j * w + i) * 4; if (Math.min(d[p], d[p + 1], d[p + 2]) < 235) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; } }
  if (x1 - x0 < 20 || y1 - y0 < 20) { x0 = y0 = 0; x1 = w; y1 = h; }
  return cuadro(c, x0, y0, x1 - x0, y1 - y0, 0);
}
let ses = null;
async function modelo(avance) {
  const dir = new URL('./modelo.onnx', import.meta.url).href; let caja = null;
  try { caja = await caches.open(CAJA); const g = await caja.match(dir); if (g) { const b = new Uint8Array(await g.arrayBuffer()); if (b.length === PESO) return b; } } catch (e) {}
  const r = await fetch(dir); if (!r.ok) throw new Error('red');
  const b = new Uint8Array(PESO), l = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await l.read(); if (done) break; if (n + value.length > PESO) throw new Error('red'); b.set(value, n); n += value.length; avance(n / PESO); }
  if (n !== PESO) throw new Error('red');
  try { await caja.put(dir, new Response(b)); } catch (e) {}
  return b;
}
export function abrir(hilos, avance = () => {}) {
  return ses = ses || (async () => {
    ort.env.wasm.numThreads = hilos; ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;
    return ort.InferenceSession.create(await modelo(avance), { executionProviders: ['wasm'] });
  })().catch(e => { ses = null; throw e; });
}
export async function leer(c) {
  const s = await ses, d = c.getContext('2d').getImageData(0, 0, N, N).data, t = new Float32Array(3 * N * N);
  for (let i = 0; i < N * N; i++) for (let j = 0; j < 3; j++) t[j * N * N + i] = d[i * 4 + j] / 127.5 - 1;
  const o = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, N, N]) });
  const q = o[s.outputNames.find(n => /pooler|embeds/.test(n)) || s.outputNames[0]], v = q.data.slice(0, q.dims.at(-1));
  let n = 0; for (const z of v) n += z * z; n = Math.sqrt(n); return v.map(z => z / n);
}
if (typeof WorkerGlobalScope !== 'undefined') self.onmessage = async e => {
  const { id, foto } = e.data, dar = (m, t) => self.postMessage({ id, ...m }, t || []);
  try {
    let b; try { b = await createImageBitmap(foto); } catch (x) { return dar({ error: 'foto' }); }
    const k = Math.min(1, 1100 / Math.min(b.width, b.height)), w = Math.round(b.width * k), h = Math.round(b.height * k), [c, x] = lienzo(w, h), l = Math.min(w, h);
    x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, w, h); b.close();
    const mini = cuadro(c, (w - l) / 2, (h - l) / 2, l, l, 0).transferToImageBitmap(); dar({ mini }, [mini]);
    await abrir(1, p => dar({ baja: p }));
    const giros = [0, 90, 270, 180];
    for (let i = 0; i < giros.length; i++) dar({ v: await leer(cuadro(c, (w - l) / 2, (h - l) / 2, l, l, giros[i])), fin: i === giros.length - 1 });
  } catch (x) { dar({ error: x.message === 'red' || x instanceof TypeError ? 'red' : 'celu', detalle: String(x && x.message || x).slice(0, 200) }); }
};
