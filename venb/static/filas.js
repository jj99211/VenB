// Filas deslizantes de imágenes (Planificador y Perfiles de puertos, desde la 4.06): las flechas avanzan casi una pantalla
// y se ocultan en los extremos. La fila también se desliza con el dedo, la rueda con mayúsculas o el teclado.
document.querySelectorAll('.fila-mapas').forEach(fila => {
  const carril = fila.querySelector('.fila-carril'), izq = fila.querySelector('.izq'), der = fila.querySelector('.der');
  const flechas = () => { izq.hidden = carril.scrollLeft < 4; der.hidden = carril.scrollLeft + carril.clientWidth >= carril.scrollWidth - 4; };
  fila.querySelectorAll('.fila-flecha').forEach(b => b.addEventListener('click', () => carril.scrollBy({ left: +b.dataset.fila * carril.clientWidth * 0.9 })));
  carril.addEventListener('scroll', flechas, { passive: true }); addEventListener('resize', flechas); flechas();
  document.addEventListener('toggle', e => { if (e.target.contains(fila)) flechas(); }, true);      // plegada no tiene ancho
  carril.querySelectorAll('img').forEach(im => im.addEventListener('load', flechas));
});
