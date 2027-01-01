// Vídeo 3D de la ruta (4.35). Copia de trabajo de cada foto o vídeo, hecha al elegirlo: reducida y en memoria. El teléfono puede dejar de entregar el original
// más tarde (fotos en la nube, poca memoria), así que al generar no se vuelve a leer.
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
import * as MB from "./video3d-mp4.js";
const LADO = 1600, esperar = ms => new Promise(r => setTimeout(r, ms));
export async function reintentar(hacer, veces = 3) { for (let i = 1; ; i++) try { return await hacer(); } catch (e) { if (i >= veces) throw e; await esperar(400 * i); } }
function aBlob(c, q) { return new Promise((ok, mal) => c.toBlob(b => b ? ok(b) : mal(new Error("sin memoria para reducir la foto")), "image/jpeg", q)); }
function lienzo(im, w, h) { const e = Math.min(1, w / im.width, h / im.height), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(im.width * e)); c.height = Math.max(1, Math.round(im.height * e)); const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, c.width, c.height); return c; }
async function abrirImagen(f) {
  try { return await createImageBitmap(f, { resizeWidth: LADO, resizeQuality: "high" }); }
  catch (e) { const i = new Image(), u = URL.createObjectURL(f); try { i.src = u; await i.decode(); return await createImageBitmap(i); } finally { URL.revokeObjectURL(u); } }
}
export async function copiarFoto(f) {
  const im = await abrirImagen(f), c = lienzo(im, LADO, LADO * 1.4), m = lienzo(im, 170, 170); im.close();
  const copia = await aBlob(c, .88), mini = m.toDataURL("image/jpeg", .8); c.width = c.height = 0; return { copia, mini };
}
// los primeros segundos, a 720p y sin sonido
export async function copiarVideo(f, segundos) {
  const input = new MB.Input({ source: new MB.BlobSource(f), formats: MB.ALL_FORMATS }), v = await input.getPrimaryVideoTrack();
  if (!v) throw new Error("no tiene imagen");
  const dur = Math.min(segundos, await input.computeDuration()), vertical = v.displayHeight > v.displayWidth, corto = Math.min(720, v.displayWidth, v.displayHeight);
  const output = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: "in-memory" }), target: new MB.BufferTarget() });
  const c = await MB.Conversion.init({ input, output, trim: { start: 0, end: dur }, audio: { discard: true }, video: { [vertical ? "width" : "height"]: Math.floor(corto / 2) * 2, frameRate: 30, bitrate: 5e6, forceTranscode: true }, showWarnings: false });
  if (!c.isValid) throw new Error("el navegador no puede leer este formato de vídeo");
  await c.execute(); const copia = new Blob([output.target.buffer], { type: "video/mp4" });
  let mini = null;
  try { const k = new MB.Input({ source: new MB.BlobSource(copia), formats: MB.ALL_FORMATS }), t = await k.getPrimaryVideoTrack(), w = await new MB.CanvasSink(t, { width: 200 }).getCanvas(await t.getFirstTimestamp() + dur * .3); mini = lienzo(w.canvas, 200, 200).toDataURL("image/jpeg", .8); } catch (e) {}
  let sonido = null;      // su sonido, por si el usuario lo quiere en el vídeo
  try { const a = await input.getPrimaryAudioTrack(); if (a) { const L = []; let n = 0; const t0 = await v.getFirstTimestamp(); for await (const b of new MB.AudioBufferSink(a).buffers(t0, t0 + dur)) { L.push(b); n = Math.max(n, b.timestamp - t0 + b.duration); } if (L.length) { const q = L[0].buffer; sonido = new AudioBuffer({ numberOfChannels: q.numberOfChannels, length: Math.ceil(n * q.sampleRate) + 1, sampleRate: q.sampleRate }); for (const b of L) { const i = Math.round((b.timestamp - t0) * q.sampleRate); for (let c = 0; c < q.numberOfChannels; c++) { const d = b.buffer.getChannelData(c); sonido.copyToChannel(i < 0 ? d.subarray(-i) : d, c, Math.max(0, i)); } } } } } catch (e) { sonido = null; }
  return { copia, mini, dur, sonido };
}
