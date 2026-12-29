// Secciones plegables (details.plegable con id): VenB recuerda en este navegador, página a página, cuáles dejaste
// abiertas o plegadas (salvo las marcadas data-sin-memoria); un enlace a #sección (o una tarjeta) la abre aunque estuviera plegada.
(() => {
  const secciones = [...document.querySelectorAll('details.plegable[id]')];
  const clave = 'venb-plegables:' + location.pathname;
  let g = {};
  try { g = JSON.parse(localStorage.getItem(clave) || '{}'); } catch (e) { /* solo es una comodidad */ }
  const recordar = d => {
    if (d.hasAttribute('data-sin-memoria')) return;   // empieza siempre como dice la página (p. ej., Registrar un brevet, plegado)
    if (d.id in g && !d.hasAttribute('data-abrir')) d.open = g[d.id];
    d.addEventListener('toggle', () => { g[d.id] = d.open; try { localStorage.setItem(clave, JSON.stringify(g)); } catch (e) {} });
  };
  secciones.forEach(recordar);
  window.venbRecordarPlegable = recordar;      // para las tarjetas que crea una página después (kilómetros por juego de ruedas)
  const abrir = id => {
    const d = id && document.getElementById(id);
    let s = d && d.closest('details.plegable');
    if (!s) return;
    for (; s; s = s.parentElement && s.parentElement.closest('details.plegable')) s.open = true;
    d.scrollIntoView();
  };
  // un dato que falta o no vale en una tarjeta plegada: se despliega, para que se vea el aviso del navegador
  document.addEventListener('invalid', e => {
    for (let s = e.target.closest('details'); s; s = s.parentElement && s.parentElement.closest('details')) s.open = true;
  }, true);
  addEventListener('hashchange', () => abrir(decodeURIComponent(location.hash.slice(1))));
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (a) abrir(decodeURIComponent(a.getAttribute('href').slice(1)));
  });
  abrir(decodeURIComponent(location.hash.slice(1)));
})();
