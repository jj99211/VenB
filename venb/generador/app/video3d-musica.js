// Vídeo 3D de la ruta (4.35): la música.
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
// Tres melodías propias, compuestas por el programa a la medida del vídeo: sin derechos de nadie y sin descargas.
const MIDI = n => 440 * 2 ** ((n - 69) / 12);
export const MELODIAS = {
  serena: { nombre: "Serena", texto: "piano suave y fondo", bpm: 72, acordes: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]] },
  camino: { nombre: "Camino", texto: "guitarra y ritmo ligero", bpm: 104, acordes: [[50, 57, 62, 66], [57, 61, 64, 69], [47, 54, 59, 62], [55, 59, 62, 67]] },
  cumbre: { nombre: "Cumbre", texto: "épica, va creciendo", bpm: 126, acordes: [[45, 52, 57, 60], [41, 48, 53, 57], [48, 52, 55, 60], [43, 50, 55, 59]] },
};
// Por trozos de 4 compases que se suman (con todas las notas en un solo contexto tarda un minuto); al final, reverberación y volumen.
export async function componer(clave, segundos, hz = 48000) {
  const M = MELODIAS[clave], compas = 240 / M.bpm, nC = Ceil(segundos / compas), n = Ceil(segundos * hz), suma = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: hz }), S = suma.getChannelData(0);
  for (let c = 0; c < nC; c += 4) {
    const ini = Math.round(c * compas * hz), d = (await trozo(clave, c, Math.min(nC, c + 4), nC, hz)).getChannelData(0);
    for (let i = 0; i < d.length && ini + i < n; i++) S[ini + i] += d[i];
  }
  const C = new OfflineAudioContext(2, n, hz), f = C.createBufferSource(), sal = C.createDynamicsCompressor(), vol = C.createGain();
  f.buffer = suma; f.connect(sal); sal.connect(vol).connect(C.destination);
  // ambiente: cuatro ecos realimentados, repartidos a izquierda y derecha (una convolución suena parecido y tarda diez veces más)
  [[.0437, -.7], [.0571, .7], [.0713, -.4], [.0893, .4]].forEach(([t, lado]) => {
    const e = C.createDelay(.2), r = C.createGain(), lp = C.createBiquadFilter(), g = C.createGain(), p = C.createStereoPanner();
    e.delayTime.value = t; r.gain.value = .74; lp.type = "lowpass"; lp.frequency.value = 2600; g.gain.value = .13; p.pan.value = lado;
    f.connect(e); e.connect(lp).connect(r).connect(e); e.connect(g).connect(p).connect(sal);
  });
  vol.gain.setValueAtTime(0, 0); vol.gain.linearRampToValueAtTime(1, 1.2); vol.gain.setValueAtTime(1, Math.max(1.3, segundos - 4)); vol.gain.linearRampToValueAtTime(0, segundos);
  f.start(); return C.startRendering();
}
const Ceil = Math.ceil, dado = () => { let sem = 7; return () => (sem = (sem * 16807) % 2147483647) / 2147483647 * 2 - 1; };
function trozo(clave, c0, c1, nC, hz) {
  const M = MELODIAS[clave], neg = 60 / M.bpm, compas = 4 * neg, segundos = (c1 - c0) * compas + 3.5, C = new OfflineAudioContext(1, Ceil(segundos * hz), hz), sal = C.destination, azar = dado();
  const ruido = C.createBuffer(1, hz * .3, hz); { const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = azar(); }
  const nota = (n, t, dur, g, tipo, corte, ataque = .005) => {
    if (t >= segundos) return;
    const o = C.createOscillator(), a = C.createGain(), f = C.createBiquadFilter();
    o.type = tipo; o.frequency.value = MIDI(n); f.type = "lowpass"; f.frequency.value = corte;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + ataque); a.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o.connect(f).connect(a); a.connect(sal); o.start(t); o.stop(t + dur + .05);
  };
  const colchon = (ac, t, g) => ac.forEach((n, i) => {
    const o = C.createOscillator(), a = C.createGain(), f = C.createBiquadFilter(); o.type = "sawtooth"; o.frequency.value = MIDI(n); o.detune.value = (i % 2 ? 5 : -5);
    f.type = "lowpass"; f.frequency.value = 700; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + compas * .4); a.gain.linearRampToValueAtTime(0, t + compas * 1.15);
    o.connect(f).connect(a); a.connect(sal); o.start(t); o.stop(t + compas * 1.2);
  });
  const bombo = (t, g) => { if (t >= segundos) return; const o = C.createOscillator(), a = C.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + .14); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + .28); o.connect(a).connect(sal); o.start(t); o.stop(t + .3); };
  const golpe = (t, g, hzf) => { if (t >= segundos) return; const s = C.createBufferSource(), a = C.createGain(), f = C.createBiquadFilter(); s.buffer = ruido; f.type = "highpass"; f.frequency.value = hzf; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + (hzf > 4000 ? .05 : .18)); s.connect(f).connect(a); a.connect(sal); s.start(t); };
  for (let c = c0; c < c1; c++) {
    const t = (c - c0) * compas, ac = M.acordes[c % 4], av = c / nC, mel = ac.map(n => n + 12);
    colchon(ac, t, clave === "cumbre" ? .035 + .03 * av : .03);
    nota(ac[0] - 12, t, compas * .9, .28, "sine", 400, .02);
    if (clave === "serena") [0, 2, 1, 3, 2, 1, 3, 2].forEach((k, i) => nota(mel[k], t + i * neg / 2, 1.8, i ? .11 : .15, "triangle", 2600));
    if (clave === "serena" && c % 2) nota(mel[3] + (c % 4 === 3 ? 2 : 5), t + neg * 2, 2.6, .1, "sine", 3000);
    if (clave === "camino") {
      [0, 1, 2, 3, 1, 2, 3, 2].forEach((k, i) => nota(mel[k], t + i * neg / 2, .7, .13, "sawtooth", 1700));
      if (c > 1) for (let i = 0; i < 4; i++) { if (i % 2 === 0) bombo(t + i * neg, .5); else golpe(t + i * neg, .09, 1500); golpe(t + (i + .5) * neg, .05, 7000); }
      if (c > 3 && c % 4 < 2) [3, 2, 3].forEach((k, i) => nota(mel[k] + 12, t + i * neg * 1.5, 1.1, .06, "triangle", 4000));
    }
    if (clave === "cumbre") {
      for (let i = 0; i < 8; i++) nota(ac[i % 2 ? 2 : 0], t + i * neg / 2, .28, .09 + .05 * av, "sawtooth", 600 + 1400 * av);
      if (c > 1) for (let i = 0; i < 4; i++) bombo(t + i * neg, .35 + .3 * av);
      if (c > 3) { golpe(t + neg, .12, 1200); golpe(t + 3 * neg, .12, 1200); [0, 2, 3, 2].forEach((k, i) => nota(mel[k] + 12, t + i * neg, .9, .05 + .05 * av, "square", 1800)); }
    }
  }
  return C.startRendering();
}
// canción del usuario: recortada o repetida hasta la duración del vídeo, con entrada y salida suaves
export async function ajustar(fichero, segundos, desde = 0, hz = 48000) {
  const tmp = new OfflineAudioContext(2, 1, hz), b = await tmp.decodeAudioData(await fichero.arrayBuffer());
  const C = new OfflineAudioContext(2, Math.ceil(segundos * hz), hz), s = C.createBufferSource(), g = C.createGain();
  s.buffer = b; s.loop = b.duration < segundos;
  g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(.85, .8); g.gain.setValueAtTime(.85, Math.max(.9, segundos - 4)); g.gain.linearRampToValueAtTime(0, segundos);
  s.connect(g).connect(C.destination); s.start(0, Math.min(desde, Math.max(0, b.duration - 1))); return C.startRendering();
}
// sonido original de los clips sobre la música, que baja mientras suenan. clips: [{t, dur, sonido: AudioBuffer}]
export async function mezclar(musica, clips, segundos, hz = 48000) {
  const C = new OfflineAudioContext(2, Math.ceil(segundos * hz), hz);
  if (musica) { const s = C.createBufferSource(), g = C.createGain(); s.buffer = musica; g.gain.setValueAtTime(1, 0); for (const c of clips) { g.gain.setValueAtTime(1, Math.max(0, c.t - .3)); g.gain.linearRampToValueAtTime(.25, c.t + .2); g.gain.setValueAtTime(.25, c.t + c.dur - .2); g.gain.linearRampToValueAtTime(1, c.t + c.dur + .3); } s.connect(g).connect(C.destination); s.start(); }
  for (const c of clips) { const s = C.createBufferSource(), g = C.createGain(), d = Math.min(c.dur, c.sonido.duration); s.buffer = c.sonido; g.gain.setValueAtTime(0, c.t); g.gain.linearRampToValueAtTime(.9, c.t + .2); g.gain.setValueAtTime(.9, c.t + d - .25); g.gain.linearRampToValueAtTime(0, c.t + d); s.connect(g).connect(C.destination); s.start(c.t, 0, d); }
  return C.startRendering();
}
