"""Página web interactiva (un solo fichero HTML): mapa, perfil y tabla de tiempos editable."""
import json
import re
from pathlib import Path

import numpy as np

from . import estilo as E

PLANTILLA = r"""<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>__TITULO__</title>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
<style>
  :root { --acento:#2c5aa0; --tinta:#1f2328; --gris:#6b7280; --linea:#e5e7eb; --fondo:#f7f7f5; --ok:#16855f; --mal:#c62828; }
  * { box-sizing:border-box; }
  body { margin:0; font:19px/1.4 system-ui, "Segoe UI", Roboto, sans-serif; color:var(--tinta); background:var(--fondo); }
  /* Cabecera: el promotor arriba y destacado; debajo la ruta (título, subtítulo, cifras en tarjetas), los botones y
     los ajustes. Todo en el flujo normal: nada se monta sobre nada, sea cual sea el ancho */
  /* la cabecera es un panel: fondo azulado que se aclara hacia abajo, borde y sombra; separada del mapa */
  header { margin:14px 20px 0; padding:18px 22px 16px; border:1px solid #d6dfec; border-radius:12px;
           background:linear-gradient(180deg, #e9f0f9 0%, #f6f9fd 45%, #fff 100%);
           box-shadow:0 1px 2px rgba(16,40,80,.06), 0 6px 18px rgba(16,40,80,.10); }
  .promotor { display:flex; flex-wrap:wrap; align-items:center; gap:12px 20px; padding-bottom:14px; margin-bottom:14px;
              border-bottom:3px solid var(--acento); }
  .promotor-logos { display:flex; flex-wrap:wrap; align-items:center; gap:14px; }
  .promotor-logos img { height:72px; max-width:260px; object-fit:contain; }
  .promotor-texto { display:flex; flex-direction:column; align-items:flex-start; gap:6px; }
  .promotor-nombre { font-size:28px; font-weight:750; line-height:1.15; letter-spacing:.2px; }
  .promotor-web { display:inline-flex; align-items:center; gap:6px; padding:4px 14px; border:1.5px solid var(--acento);
                  border-radius:999px; color:var(--acento); font-size:16px; font-weight:600; text-decoration:none; }
  .promotor-web:hover { background:var(--acento); color:#fff; }
  h1 { margin:0; font-size:26px; line-height:1.2; letter-spacing:.2px; }
  .subtitulo { margin:4px 0 0; color:var(--gris); font-size:18px; }
  .subtitulo:empty { display:none; }
  .datos { display:flex; flex-wrap:wrap; gap:10px; margin-top:14px; }
  .dato { display:flex; flex-direction:column; min-width:96px; padding:7px 14px; background:#fff;
          border:1px solid #dbe3ee; border-radius:8px; box-shadow:0 1px 2px rgba(16,40,80,.05); }
  .dato b { font-size:24px; line-height:1.15; font-variant-numeric:tabular-nums; }
  .dato span { font-size:14px; color:var(--gris); }
  .dato.ancho { min-width:0; }
  .acciones { display:flex; flex-wrap:wrap; gap:10px; margin-top:14px; }
  .acciones[hidden] { display:none; }
  #acciones-sup:not([hidden]) + #acciones { margin-top:10px; }
  .boton { display:inline-flex; align-items:center; gap:8px; padding:9px 18px; border-radius:8px; font:600 17px/1.2 system-ui, sans-serif;
           text-decoration:none; cursor:pointer; border:2px solid var(--acento); }
  .boton[hidden] { display:none; }
  .boton.principal { background:var(--acento); color:#fff; }
  .boton.principal:hover { background:#234a85; border-color:#234a85; }
  .boton.secundario { background:#fff; color:var(--acento); }
  .boton.secundario:hover { background:#eef3fb; }
  .controles { display:flex; flex-wrap:wrap; gap:10px 18px; align-items:end; margin-top:14px; padding-top:12px; border-top:1px solid #dbe3ee; }
  .controles label[hidden] { display:none; }
  .controles label.casilla { flex-direction:row; align-items:flex-start; gap:8px; padding-bottom:4px; color:var(--tinta); }
  .controles label.casilla input { margin-top:5px; }
  .controles label.casilla small { display:block; color:var(--gris); font-size:14px; }
  .controles label { display:flex; flex-direction:column; font-size:16px; color:var(--gris); gap:2px; }
  .controles input, .controles select { font:inherit; padding:4px 6px; border:1px solid #ccc; border-radius:4px; }
  .controles input[type=number] { width:120px; }
  .dias { display:flex; gap:6px; flex-wrap:wrap; margin-top:10px; }
  .dias:empty { display:none; }
  .chip { color:#fff; padding:4px 10px; border-radius:4px; font-weight:600; font-size:17px; }
  @media (max-width: 640px) {
    header { margin:8px 8px 0; padding:12px 14px; border-radius:10px; }
    .promotor-logos img { height:56px; }
    .promotor-nombre { font-size:23px; }
    h1 { font-size:22px; }
    .datos { gap:6px; }
    .dato { min-width:0; padding:5px 10px; }
    .dato b { font-size:19px; }
    .dato span { font-size:13px; }
    .boton { padding:8px 14px; font-size:16px; }
  }
  .credito { margin-top:10px; }
  .credito a { display:inline-flex; align-items:center; gap:6px; color:var(--gris); text-decoration:none; font-size:14px; }
  .credito a:hover { text-decoration:underline; }
  .credito img { height:20px; opacity:.75; }
  main { display:grid; grid-template-columns:minmax(0, 1.25fr) minmax(0, 1fr); gap:14px; padding:14px 20px; }
  @media (max-width: 1500px) { main { grid-template-columns:1fr; } }
  .insertada #mapa { height:560px; min-height:0; }
  .insertada .tabla { max-height:none; }
  #mapa { height:62vh; min-height:420px; border-radius:6px; border:1px solid var(--linea); }
  #perfil { width:100%; height:340px; background:#fff; border:1px solid var(--linea); border-radius:6px; margin-top:10px; }
  .tabla { overflow:auto; max-height:calc(62vh + 350px); background:#fff; border:1px solid var(--linea); border-radius:6px; }
  table { border-collapse:collapse; width:100%; font-variant-numeric:tabular-nums; }
  table { font-size:16px; }
  th, td { padding:5px 7px; border-bottom:1px solid var(--linea); text-align:right; white-space:nowrap; }
  th { position:sticky; top:0; background:#2c5aa0; color:#fff; font-weight:600; font-size:14px; line-height:1.15; white-space:normal; z-index:1; }
  /* Sin sitio para todas las columnas (blog, móvil, iframe): fuera las secundarias; si aún no cabe, la tabla se desplaza */
  @media (max-width: 1100px) { .c2 { display:none; } }
  @media (min-width: 1501px) and (max-width: 2100px) { .c2 { display:none; } }
  @media (max-width: 640px) { .c3 { display:none; } th, td { padding:4px 5px; } table { font-size:15px; } td.n { white-space:normal; } td input { width:3.2em; } }
  td.n { text-align:left; }
  tr.ctrl td { font-weight:650; background:#fafafa; }
  td input { width:4.2em; font:inherit; padding:1px 3px; border:1px solid #ccc; border-radius:3px; text-align:right; }
  .pos { color:var(--ok); } .neg { color:var(--mal); font-weight:700; }
  .dia { display:inline-block; width:16px; height:16px; border-radius:2px; margin-right:5px; vertical-align:middle; }
  .caja { color:#fff; padding:10px 14px; border:3px solid #000; font-weight:600; line-height:1.3; font-size:18px; }
  .caja b { font-size:21px; }
  .caja-extra { padding:8px 14px 10px; font-size:16px; line-height:1.35; color:#222; background:#fff; }
  .caja-extra:empty { display:none; }
  .tiempo-corto { margin-bottom:6px; } .tiempo-nota { color:var(--gris); font-size:13px; }
  .street-view { display:inline-block; font-weight:600; }
  .leaflet-tooltip { font-size:16px; }
  .wpt { background:#fff; border:2px solid #333; border-radius:50%; display:flex; align-items:center; justify-content:center;
         font-size:17px; line-height:1; box-shadow:0 1px 3px rgba(0,0,0,.45); }
  .leaflet-tooltip.etiqueta { font-size:14px; font-weight:600; padding:1px 6px; background:rgba(255,255,255,.88);
         border:1px solid #888; border-radius:3px; box-shadow:none; }
  .leaflet-tooltip.etiqueta::before { display:none; }
  .leaflet-control-attribution { font-size:14px; }
  .leaflet-bar a { width:44px !important; height:44px !important; line-height:44px !important; font-size:28px !important; }
  .leaflet-popup-content { margin:0; } .leaflet-popup-content-wrapper { padding:0; border-radius:0; overflow:hidden; }
  footer { color:var(--gris); font-size:15px; padding:0 20px 16px; }
  /* Vista grande (móvil): solo el mapa o solo el perfil, a toda la ventana, con botones grandes abajo. Capa fija, no
     la API de pantalla completa (no va en el iPhone ni dentro de un iframe); «atrás» del móvil la cierra */
  #vista { position:fixed; inset:0; z-index:5000; background:#fff; display:flex; flex-direction:column; }
  #vista[hidden] { display:none; }
  #vista-cuerpo { flex:1; min-height:0; position:relative; }
  #vista-cuerpo #mapa { height:100% !important; min-height:0; border:0; border-radius:0; }
  #vista-cuerpo #perfil { margin:0; border:0; border-radius:0; }
  #vista-barra { display:flex; gap:8px; padding:8px; padding-bottom:calc(8px + env(safe-area-inset-bottom)); background:#1f2328; }
  #vista-barra button { flex:1; min-height:56px; font:600 18px/1.1 system-ui, sans-serif; border:0; border-radius:10px;
                        background:#fff; color:#1f2328; cursor:pointer; }
  #vista-barra button.volver { background:var(--acento); color:#fff; }
  #vista-barra button[hidden] { display:none; }
  body.con-vista { overflow:hidden; }
  /* rótulo flotante de «Llevar en el móvil»: solo con ratón (en pantallas táctiles, la explicación va en la ventana del botón) */
  .con-rotulo { position:relative; display:inline-flex; }
  .rotulo-movil { display:none; position:absolute; left:0; top:calc(100% + 8px); z-index:2000; width:min(440px, 80vw); padding:10px 14px; border-radius:8px;
                  background:#222; color:#fff; font-size:15px; line-height:1.45; box-shadow:0 4px 14px rgba(0,0,0,.3); pointer-events:none; }
  @media (hover:hover) and (pointer:fine) { .con-rotulo:hover #llevar:not([hidden]) + .rotulo-movil, #llevar:focus-visible + .rotulo-movil { display:block; } }
  dialog#movil { max-width:420px; border:1px solid #ccc; border-radius:12px; padding:18px 20px; text-align:center; }
  dialog#movil svg { width:240px; height:240px; }
  dialog#movil p { margin:8px 0; }
  dialog#movil .url { font-size:13px; color:var(--gris); word-break:break-all; }
  .segmentos[hidden] { display:none; }
  .segmentos { display:inline-flex; align-items:center; gap:0; font-size:15px; }
  .segmentos button { border:1px solid var(--acento); background:#fff; color:var(--acento); padding:5px 10px; font:inherit; cursor:pointer; margin-left:-1px; }
  .segmentos button:first-of-type { border-radius:6px 0 0 6px; margin-left:8px; } .segmentos button:last-of-type { border-radius:0 6px 6px 0; }
  .segmentos button.activo { background:var(--acento); color:#fff; }
  dialog#movil .nota-movil { font-size:14px; color:var(--gris); }
  .tiempo { margin:0 20px 14px; padding:12px 16px; background:#fff; border:1px solid var(--linea); border-radius:10px; }
  .tiempo[hidden] { display:none; }
  .tiempo h2 { margin:0 0 4px; font-size:20px; }
  .tiempo .suave, .tiempo-pie { color:var(--gris); }
  .tiempo-controles { display:flex; flex-wrap:wrap; gap:10px; align-items:end; margin:8px 0; }
  .tiempo-controles label[hidden] { display:none; }
  .tiempo-aviso { color:var(--mal); }
  .tiempo-resumen { font-size:16px; }
  .tiempo-cielos { font-size:22px; letter-spacing:2px; margin-right:6px; }
  .tiempo-detalle summary { cursor:pointer; font-weight:600; margin:6px 0; color:#2c5aa0; }
  .flecha-sentido, .flecha-viento { background:none; border:0; }
  .flecha-viento svg { filter:drop-shadow(0 0 1.5px rgba(0,0,0,.6)); }
  .leyenda-mapa { font-size:14px; color:#444; margin:4px 2px; }
  [hidden] { display:none !important; }
  .tiempo-tabla { overflow-x:auto; }
  .tiempo-tabla table { border-collapse:collapse; width:100%; font-size:15px; }
  .tiempo-tabla th, .tiempo-tabla td { padding:4px 8px; border-bottom:1px solid var(--linea); text-align:left; white-space:nowrap; }
  .tiempo-tabla .num { text-align:right; }
  .tiempo-pie { font-size:13px; }
  /* «Imprimir mi versión»: A4 con la cabecera, el mapa, el perfil y la tabla con los tiempos de la página (con los
     cambios hechos en ella), sin botones ni ajustes */
  @media print {
    @page { size:A4; margin:10mm; }
    body { background:#fff; font-size:12px; }
    header { margin:0 0 4mm; padding:0; border:0; box-shadow:none; background:none; }
    .acciones, .controles, #vista, dialog, .leaflet-control-container, .credito, .tiempo-controles { display:none !important; }
    .tiempo { border:0; margin:0; padding:0; break-before:page; }
    main { display:block; padding:0; }
    #mapa { height:115mm !important; min-height:0; break-inside:avoid; }
    #perfil { height:55mm !important; break-inside:avoid; }
    .tabla { max-height:none !important; overflow:visible; border:0; break-before:page; }
    th { position:static; }
    td input { border:0; width:auto; }
    .c2, .c3 { display:none; }
    footer { padding:0; font-size:10px; }
    .impreso { display:block !important; }
  }
  .impreso { display:none; color:var(--gris); font-size:13px; margin-top:4px; }
</style>
</head>
<body>
<header>
  __MARCA__
  <h1 id="titulo"></h1>
  <p class="subtitulo" id="subtitulo"></p>
  <div class="datos" id="resumen"></div>
  <div class="dias" id="dias"></div>
  <p class="impreso" id="impreso"></p>
  <!-- primera fila: volver a la página de origen y llevar en el móvil (solo si hay alguno); segunda: lo demás -->
  <div class="acciones" id="acciones-sup" hidden>
    <span class="con-rotulo"><button type="button" class="boton secundario" id="llevar" hidden aria-describedby="rotulo-movil"><span aria-hidden="true">📍</span> Llevar en el móvil</button><span class="rotulo-movil" id="rotulo-movil" role="tooltip">Si descargas la ruta en el móvil, podrás hacer consultas en cualquier punto del track, incluso sin cobertura, para saber dónde estás, cuáles son los siguientes controles y cómo vas de tiempo según la planificación que te proponemos. (No es una aplicación para registrar el track, solo para situarte con datos. ¡Pruébala!)</span></span>
  </div>
  <div class="acciones" id="acciones">
    <button type="button" class="boton principal" id="descargar-gpx" title="Track con los controles, la salida, la llegada y los demás puntos como waypoints (tipos de Garmin Connect)"><span aria-hidden="true">⬇</span> Descargar GPX con waypoints</button>
    <button type="button" class="boton secundario" id="ver-grande" title="Solo el mapa (o el perfil) a toda la pantalla: cómodo en el móvil"><span aria-hidden="true">🗺</span> Ver mapa en grande</button>
    <button type="button" class="boton secundario" id="abrir-pdf" hidden title="La infografía de la ruta en PDF, para imprimirla o guardarla"><span aria-hidden="true">📄</span> Infografía (PDF)</button>
    <button type="button" class="boton secundario" id="abrir-ficha" hidden title="La ficha de la ruta del club, en PDF"><span aria-hidden="true">📄</span> Ficha de club (PDF)</button>
    <button type="button" class="boton secundario" id="abrir-basica" hidden title="Una hoja con el mapa, las cifras y el perfil, en PDF"><span aria-hidden="true">📄</span> Ficha básica (PDF)</button>
    <button type="button" class="boton secundario" id="imprimir" title="Mapa, perfil y tabla con tus cambios (hora de salida, paradas…): en el diálogo de impresión, elige «Guardar como PDF» si lo quieres en el móvil o el ordenador"><span aria-hidden="true">🖨</span> Imprimir mi versión</button>
  </div>
  <div class="controles">
    <label>Salida <input type="datetime-local" id="salida"></label>
    <label><span id="etiqueta-limite">Límite (h)</span> <input type="number" id="limite" step="0.5" min="1"></label>
    <label title="Se aplica a los controles intermedios que no tienen una parada propia; los demás puntos llevan la parada indicada en la tabla">Tiempo de parada por defecto en los controles (min) <input type="number" id="defecto" step="5" min="0"></label>
    <label>Mapa base
      <select id="base"><option value="ign_mtn">IGN: topográfico (MTN)</option><option value="ign_base">IGN Base</option><option value="ign_orto">IGN: ortofoto con rótulos</option><option value="topo">OpenTopoMap</option><option value="osm">OpenStreetMap</option></select>
    </label>
    <span class="segmentos" id="tramos" hidden role="group" aria-label="Longitud de los tramos del perfil">Tramos del perfil
      <button type="button" data-km="1">1 km</button><button type="button" data-km="0.5">500 m</button><button type="button" data-km="0.2">200 m</button></span>
    <label class="casilla"><input type="checkbox" id="nombres" checked><span>Ver los nombres de los puntos<small>en el mapa y en el perfil; sin marcar, al pasar el ratón por encima</small></span></label>
    <label class="casilla" id="caja-viento" hidden><input type="checkbox" id="ver-viento" checked><span>Ver el viento en el mapa<small>con la previsión consultada, a tu hora de paso</small></span></label>
  </div>
</header>
<main>
  <section>
    <div id="mapa"></div>
    <p class="leyenda-mapa" id="leyenda-viento" hidden>Viento a tu paso (hacia dónde sopla): <b style="color:#c0392b">➤</b> de cara · <b style="color:#6b6b6b">➤</b> de costado · <b style="color:#2e8b57">➤</b> a favor · en un círculo, junto al track · cuanto más grande, más fuerte</p>
    <p class="leyenda-mapa" id="leyenda-firme" hidden></p>
    <svg id="perfil" preserveAspectRatio="none"></svg>
    <p class="leyenda-mapa" id="leyenda-noche" hidden></p>
  </section>
  <section class="tabla"><table id="tabla"></table></section>
</main>
<section id="tiempo" class="tiempo" hidden>
  <h2>🌦 Tiempo previsto a tu paso</h2>
  <p class="suave">Temperatura, viento (de cara, de costado o a favor según la dirección de la marcha) y lluvia a la hora a la que pasarás por cada punto, con la salida y las paradas de esta página. Hay previsión hasta unos 16 días antes; más allá de 3 días es poco fiable.</p>
  <div class="tiempo-controles"><label>Salida para la previsión <input type="datetime-local" id="tiempo-salida"></label>
    <button type="button" class="boton principal" id="tiempo-ver">Consultar la previsión</button></div>
  <div id="tiempo-res" aria-live="polite"></div>
</section>
<div id="vista" hidden role="dialog" aria-label="Vista grande">
  <div id="vista-cuerpo"></div>
  <div id="vista-barra">
    <button type="button" class="volver" id="vista-volver">✕ Volver</button>
    <button type="button" id="vista-cambiar">Perfil</button>
    <button type="button" id="vista-pdf" hidden>📄 PDF</button>
  </div>
</div>
<dialog id="movil" aria-labelledby="movil-titulo">
  <h2 id="movil-titulo" style="margin:0 0 6px;font-size:21px">Llevar la ruta en el móvil</h2>
  <div id="movil-pc">
    <p>Escanea el código con la cámara del móvil: se abre esta página en el móvil. Allí, pulsa <b>«Abrir en VenB móvil»</b> para guardar la ruta en la aplicación y consultar dónde estás aunque no tengas cobertura.</p>
    <div id="movil-qr"></div>
    <p class="url" id="movil-url"></p>
  </div>
  <div id="movil-tel">
    <p>Se abre <b>VenB móvil</b>, la aplicación para llevar rutas en el móvil, con esta ruta lista para guardarla. Después sabrás dónde estás y cuánto falta, aunque no tengas cobertura.</p>
    <p><a class="boton principal" id="movil-abrir" href="#"><span aria-hidden="true">📍</span> Abrir en VenB móvil</a></p>
    <p class="nota-movil" id="movil-envio" hidden></p>
  </div>
  <p class="nota-movil">¿No se abre la ruta en la aplicación? <a href="#" id="movil-archivo">Descarga el archivo de la ruta</a> y, en VenB móvil, pulsa «＋ Añadir una ruta» y elígelo.</p>
  <p><button type="button" class="boton secundario" onclick="this.closest('dialog').close()">Cerrar</button></p>
</dialog>
<footer>Mapa: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC-BY-SA) · © <a href="https://www.ign.es" target="_blank" rel="noopener">IGN España</a> (CC BY 4.0).<br>
Altitudes: EU-DEM 25 m (<a href="https://www.opentopodata.org" target="_blank" rel="noopener">OpenTopoData</a>).<br>
<span id="nota-velocidad">Velocidad según la pendiente media del tramo (ascenso/distancia), con pérdida por fatiga a lo largo de la ruta.</span>
<span id="nota-pie"></span>
__CREDITO__</footer>
<script>
// Tiempo previsto, día y noche y flechas del mapa (tiempo.js, compartido con VenB móvil)
__TIEMPO_JS__
// FICHA = true en la copia para publicar en una web (Planificador, «Ruta para una web»): tiempos desde la salida, sin fecha, cierres ni márgenes
const FICHA = false;
// «Ruta para una web»: VenB móvil (la aplicación para el móvil) {base, url, pagina, qr}: url, enlace directo solo en la web
// de la aplicación (?ruta=); pagina y qr (de esta página, con #llevar), solo si se sabe la dirección de la web
const APP = null;
const D = __DATOS__;
// horario del plan (Planificador): sin hora de salida, tiempos desde la salida; sin límite, sin cierres ni márgenes
const CON_SALIDA = !FICHA && (!D.horario || D.horario.salida !== false);
const CON_LIMITE = !FICHA && (!D.horario || D.horario.limite !== false);
// Perfiles de puertos: la página de un puerto no habla de tiempos (sin velocidad, paradas, llegada ni salida)
const PUERTO = !!D.puerto;
// longitud de los bloques del perfil de un puerto: la elegida al generar; se cambia con los botones
let tramoKm = D.tramo_km || (D.total_km < 3 ? 0.2 : D.total_km <= 6 ? 0.5 : 1);
if (PUERTO && document.getElementById("nota-velocidad")) document.getElementById("nota-velocidad").remove();
if (PUERTO) {
  const caja = document.getElementById("tramos");
  caja.hidden = false;
  const marcar = () => caja.querySelectorAll("button").forEach(b => b.classList.toggle("activo", +b.dataset.km === tramoKm));
  caja.querySelectorAll("button").forEach(b => b.onclick = () => { tramoKm = +b.dataset.km; marcar(); dibujarPerfil(calcular()); });
  marcar();
}
// ruta libre: el límite es un objetivo, no un cierre; llegar tarde cuenta a partir de 5 min (antes suele ser redondeo)
const OBJETIVO = !!(D.horario && D.horario.objetivo), TOLERANCIA = 5;
const tarde = r => CON_LIMITE && r.margen < -TOLERANCIA;
const retraso = min => { min = Math.round(min); return min < 60 ? `${min} min` : dur(min) + " h"; };
const COLORES = __COLORES__;
const ICONOS = __ICONOS__;
const SIN_ICONO_PERFIL = ["salida", "llegada", "meta"];
const kmTexto = k => k < 100 ? "km " + k.toFixed(1).replace(".", ",") : "km " + k.toFixed(0);
const icono = r => r.tipo && ICONOS[r.tipo] ? ICONOS[r.tipo] + " " : "";
const MESES = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const MESES_L = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];

const V = D.velocidades;
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function velocidadBase(p) {
  const t = V.tramos;
  for (let i = 0; i < t.length; i++) if (p < t[i][0] || (i === t.length - 1 && p <= t[i][0])) return t[i][1];
  return V.resto;
}
const fatiga = f => 1 - Math.min(Math.floor(f / (V.fatiga_cada || 1) + 1e-6) * V.fatiga_pct, V.fatiga_max_pct) / 100;
const hhmm = d => d.toTimeString().slice(0,5);
const desde = d => "+" + dur((d - estado.salida) / 60e3);                 // tiempo desde la salida (ficha)
const momento = d => CON_SALIDA ? `${d.getDate()} · ${hhmm(d)}` : desde(d);
const hora = d => CON_SALIDA ? hhmm(d) : desde(d);
function dur(min, signo) {
  const neg = min < 0; min = Math.round(Math.abs(min));
  return (neg ? "−" : signo ? "+" : "") + Math.floor(min/60) + ":" + String(min%60).padStart(2,"0");
}
const diaDe = (t, t0) => !CON_SALIDA ? Math.floor((t - t0) / 864e5) : Math.round((new Date(t.getFullYear(),t.getMonth(),t.getDate()) - new Date(t0.getFullYear(),t0.getMonth(),t0.getDate())) / 864e5);
const color = d => COLORES[((d % COLORES.length) + COLORES.length) % COLORES.length];
function aLocal(d) { const z = n => String(n).padStart(2,"0"); return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; }

const estado = { salida: new Date(D.salida), limite: D.limite_h, defecto: D.parada_defecto,
                 paradas: D.puntos.map(p => p.parada) };

function calcular() {
  const t0 = estado.salida, total = D.total_km, n = D.puntos.length;
  let ant = null;
  return D.puntos.map((p, i) => {
    const r = Object.assign({}, p);
    if (!ant) { r.llegada = r.salida = t0; r.vel = 0; r.parada = 0; }
    else {
      r.vel = velocidadBase(p.pendiente) * fatiga(p.km / total) * (V.factor || 1);
      r.llegada = new Date(ant.salida.getTime() + p.km_tramo / r.vel * 3600e3);
      let par = estado.paradas[i];
      if (par === null) par = (p.control && i < n - 1) ? estado.defecto : 0;
      r.parada = par;
      r.salida = new Date(r.llegada.getTime() + par * 60e3);
    }
    r.cierre = p.cierre_hoja ? new Date(p.cierre_hoja) : p.cierre_h != null ? new Date(t0.getTime() + p.cierre_h * 3600e3)
      : new Date(t0.getTime() + p.km / total * estado.limite * 3600e3);
    r.margen = (r.cierre - r.salida) / 60e3;   // al reanudar la marcha: llegada + parada
    r.apertura = p.apertura_hoja ? new Date(p.apertura_hoja) : p.apertura_h != null ? new Date(t0.getTime() + p.apertura_h * 3600e3) : null;
    r.antes = r.apertura && r.llegada < r.apertura;
    r.dia = diaDe(r.llegada, t0);
    ant = r; return r;
  });
}

// ---------- mapa
const mapa = L.map("mapa", { zoomSnap: 0.25 });
const capas = {
  topo: L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", { maxZoom: 17, attribution: "© <a href='https://www.openstreetmap.org/copyright' target='_blank' rel='noopener'>OpenStreetMap</a>, <a href='https://opentopomap.org' target='_blank' rel='noopener'>OpenTopoMap</a>" }),
  osm: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© <a href='https://www.openstreetmap.org/copyright' target='_blank' rel='noopener'>OpenStreetMap</a>" }),
  ign_mtn: L.tileLayer("https://tms-mapa-raster.ign.es/1.0.0/mapa-raster/{z}/{x}/{y}.jpeg", { tms: true, maxZoom: 17, attribution: "© <a href='https://www.ign.es' target='_blank' rel='noopener'>IGN España</a> (CC BY 4.0)" }),
  ign_base: L.tileLayer("https://tms-ign-base.idee.es/1.0.0/IGNBaseTodo/{z}/{x}/{y}.jpeg", { tms: true, maxZoom: 17, attribution: "© <a href='https://www.ign.es' target='_blank' rel='noopener'>IGN España</a> (CC BY 4.0)" }),
  ign_orto: L.layerGroup([
    L.tileLayer("https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/{z}/{x}/{y}.jpeg", { tms: true, maxZoom: 19, attribution: "PNOA © <a href='https://www.ign.es' target='_blank' rel='noopener'>IGN España</a> (CC BY 4.0)" }),
    L.tileLayer("https://tms-ign-base.idee.es/1.0.0/IGNBaseOrto/{z}/{x}/{y}.png", { tms: true, maxZoom: 19 })]),
};
const selBase = document.getElementById("base");
selBase.value = capas[D.base] ? D.base : "topo";
let capa = capas[selBase.value].addTo(mapa);
document.getElementById("base").onchange = e => { mapa.removeLayer(capa); capa = capas[e.target.value].addTo(mapa); };
const grupoTrack = L.layerGroup().addTo(mapa), grupoFirme = L.layerGroup().addTo(mapa), grupoFlechas = L.layerGroup().addTo(mapa),
      grupoViento = L.layerGroup().addTo(mapa), grupoPuntos = L.layerGroup().addTo(mapa);
const TRAZO = D.trazo || D.track.map(t => [t[0], t[1], t[3]]);   // por si faltara el trazo
mapa.fitBounds(L.latLngBounds(TRAZO.map(t => [t[0], t[1]])), { padding: [20, 20] });
// flechas del sentido de la marcha sobre el track (4.10), cada poco en la pantalla, a cualquier zoom
VenBTiempo.flechasSentido(mapa, TRAZO, grupoFlechas);

function horaEnKm(res, km) {
  let i = 1; while (i < res.length - 1 && res[i].km < km) i++;
  const a = res[i-1], b = res[i], f = Math.max(0, Math.min(1, (km - a.km) / Math.max(b.km - a.km, 1e-9)));
  return new Date(a.salida.getTime() + f * (b.llegada - a.salida));
}

function popup(r) {
  const tit = icono(r) + esc((r.control ? r.control + " - " : "") + r.nombre.toUpperCase());
  const linea = `${hora(r.llegada)} h${r.parada ? ` (+${r.parada} min)` : ""}` + (CON_LIMITE ? ` &lt; ${hora(r.cierre)} h<br>
    ${OBJETIVO && tarde(r) ? `${retraso(-r.margen)} después del objetivo` : `margen ${dur(r.margen, true)} h`}` : "");
  return `<div class="caja" style="background:${color(r.dia)}"><b>${tit}</b><br>
    km ${r.km.toFixed(0)} (+${r.asc_total.toFixed(0)} m) · ${r.alt.toFixed(0)} m<br>
    ${linea}</div>` + extra(r.lat, r.lon, r.km);
}
// debajo de cada ventana del mapa: el tiempo previsto a esa hora (si ya se ha consultado) y el enlace a Street View
let PREVISION = null;
const extra = (lat, lon, km) => `<div class="caja-extra">${VenBTiempo.corto(PREVISION, km)}${VenBTiempo.streetView(lat, lon)}</div>`;
// al tocar el track: km, altitud, hora de paso (con horario), tiempo previsto y Street View
function ventanaTrack(e, res) {
  let mejor = 0, dmin = Infinity;
  TRAZO.forEach((t, i) => { const d = (t[0] - e.latlng.lat) ** 2 + ((t[1] - e.latlng.lng) * Math.cos(t[0] * Math.PI / 180)) ** 2; if (d < dmin) { dmin = d; mejor = i; } });
  const t = TRAZO[mejor], km = t[2];
  let ele = null;
  for (let i = 1; i < D.track.length; i++) if (D.track[i][3] >= km) { const a = D.track[i - 1], b = D.track[i], f = (km - a[3]) / Math.max(b[3] - a[3], 1e-9); ele = a[2] + f * (b[2] - a[2]); break; }
  const paso = PUERTO ? "" : `<br>${CON_SALIDA ? "paso hacia las" : "paso:"} ${hora(horaEnKm(res, km))} h`;
  L.popup({ maxWidth: 320 }).setLatLng([t[0], t[1]])
    .setContent(`<div class="caja-extra"><b>km ${km.toFixed(1).replace(".", ",")}</b>${ele != null ? ` · ${Math.round(ele)} m` : ""}${paso}</div>` + extra(t[0], t[1], km))
    .openOn(mapa);
}

function dibujarMapa(res) {
  grupoTrack.clearLayers(); grupoPuntos.clearLayers();
  let tramo = [], diaAct = null;
  const cerrar = () => { if (tramo.length > 1) L.polyline(tramo, { color: color(diaAct), weight: 7, opacity: .9 }).addTo(grupoTrack); };
  const halo = L.polyline(TRAZO.map(t => [t[0], t[1]]), { color: "#111", weight: 11, opacity: .45 }).addTo(grupoTrack);
  let j = 1;
  for (const t of TRAZO) {
    while (j < res.length - 1 && res[j].km < t[2]) j++;
    const a = res[j-1], b = res[j], f = Math.max(0, Math.min(1, (t[2] - a.km) / Math.max(b.km - a.km, 1e-9)));
    const d = diaDe(new Date(a.salida.getTime() + f * (b.llegada - a.salida)), estado.salida);
    if (d !== diaAct) { if (tramo.length) { tramo.push([t[0], t[1]]); cerrar(); } tramo = [[t[0], t[1]]]; diaAct = d; }
    else tramo.push([t[0], t[1]]);
  }
  cerrar();
  grupoTrack.eachLayer(l => l.on("click", e => ventanaTrack(e, res)));
  // puntos de la ruta: los controles y los destacados, círculo grande; los demás, el icono de su tipo (o un círculo
  // pequeño si no tiene). El nombre, siempre visible salvo que se desmarque «Nombres de los puntos».
  const fijos = document.getElementById("nombres").checked, ultimo = res.length - 1;
  res.forEach((r, i) => {
    // llegada en el mismo sitio que la salida: sin rótulo propio, que taparía el de la salida
    const repetido = i === ultimo && i > 0 && Math.abs(r.lat - res[0].lat) < 0.002 && Math.abs(r.lon - res[0].lon) < 0.002;
    let m;
    if (r.control || r.destacado)
      m = L.circleMarker([r.lat, r.lon], { radius: 11, color: tarde(r) ? "#c62828" : "#111", weight: 4, fillColor: "#fff", fillOpacity: 1 });
    else if (r.tipo && ICONOS[r.tipo])
      m = L.marker([r.lat, r.lon], { icon: L.divIcon({ className: "wpt", html: ICONOS[r.tipo], iconSize: [30, 30] }), riseOnHover: true,
                                     zIndexOffset: i === 0 ? 1000 : 0 });   // la salida, por encima de la llegada
    else
      m = L.circleMarker([r.lat, r.lon], { radius: 6, color: "#333", weight: 2, fillColor: "#fff", fillOpacity: 1 });
    m.bindPopup(() => popup(r));      // al abrirla: con la previsión, si ya la hay
    if (!repetido)
      m.bindTooltip(esc((r.control ? r.control + " " : "") + r.nombre),
                    { direction: "right", offset: [14, 0], permanent: fijos, className: fijos ? "etiqueta" : "" });
    m.addTo(grupoPuntos);
  });
}

// ---------- firme (4.10): asfalto o tierra según OpenStreetMap, en una franja sobre el eje del perfil y, en el mapa,
// tierra con bordes marrones y asfalto con discontinua blanca (VenBTiempo.pintarFirme); debajo del mapa, los km de cada tipo y el aviso
const FIRME_COL = { asfalto: "#4a4a4a", tierra: "#b5793a", "?": "#d6d6d6" };
function firmePerfil(X, y0) {
  if (!D.firme || !D.firme.tramos) return "";
  return D.firme.tramos.map(([a, b, t]) => `<rect x="${X(a)}" y="${y0 - 9}" width="${Math.max(1, X(b) - X(a))}" height="9" fill="${FIRME_COL[t] || FIRME_COL["?"]}"><title>${t === "?" ? "firme sin dato" : t}: km ${kmTexto(a).slice(3)}–${kmTexto(b).slice(3)}</title></rect>`).join("");
}
const panelFirme = () => VenBTiempo.panelFirme(mapa);
function dibujarFirme() {
  const ley = document.getElementById("leyenda-firme");
  grupoFirme.clearLayers();
  if (!D.firme || !D.firme.tramos || PUERTO) { ley.hidden = true; return; }
  VenBTiempo.pintarFirme(mapa, TRAZO, D.firme, grupoFirme, 7);
  const k = D.firme.km || {}, n = v => (v || 0).toFixed(0);
  ley.innerHTML = `Firme: <b style="color:${FIRME_COL.asfalto}">▬</b> asfalto ${n(k.asfalto)} km · <b style="color:${FIRME_COL.tierra}">▬</b> tierra ${n(k.tierra)} km`
    + " (en el mapa, la tierra con bordes marrones y el asfalto con línea discontinua blanca)"
    + (k["?"] >= 0.5 ? ` · <b style="color:#bbb">▬</b> sin dato ${n(k["?"])} km` : "")
    + `. <span class="suave">La información del firme sale de OpenStreetMap y puede estar incompleta.</span>`;
  ley.hidden = false;
}

// ---------- perfil (SVG)
function dibujarPerfil(res) {
  const svg = document.getElementById("perfil");
  const conIcono = res.filter(r => r.tipo && ICONOS[r.tipo] && !SIN_ICONO_PERFIL.includes(r.tipo));
  const R = 13, FILA = 2 * R + 20;
  const W = svg.clientWidth || 800, m = { l: 80, r: 12, t: 26, b: 52 };
  const total = D.total_km, maxTrack = Math.max(...D.track.map(t => t[2]));
  // un puerto: el eje empieza cerca del pie (desde 0, la subida se vería plana)
  const minTrack = Math.min(...D.track.map(t => t[2]));
  const BASE = PUERTO ? Math.max(0, Math.floor((minTrack - Math.max(maxTrack - minTrack, 60) * 0.35) / 50) * 50) : 0;
  // fila de cada icono (sube una si toca a otro); el perfil deja arriba sitio para todas. Con «Nombres de los
  // puntos», el nombre va junto al disco (a la derecha; a la izquierda si no cabe) y cuenta para los choques.
  const conNombre = document.getElementById("nombres").checked;
  const anchoNombre = r => conNombre ? esc(r.nombre).length * 8.2 + 8 : 0;
  const filaDe = [], ladoDe = [], puestos = [];
  for (const r of conIcono) {
    const x = m.l + r.km / total * (W - m.l - m.r), w = anchoNombre(r);
    const izq = w && x + R + w > W - m.r;
    const a = izq ? x - R - w : x - R - 15, b = izq ? x + R + 15 : x + R + w;
    let n = 0; while (puestos.some(([a2, b2, n2]) => n2 === n && a < b2 + 6 && a2 < b + 6)) n++;
    puestos.push([a, b, n]); filaDe.push(n); ladoDe.push(izq);
  }
  const nFilas = filaDe.length ? Math.max(...filaDe) + 1 : 0;
  // 340 px de alto (como en la hoja de estilo) más lo que ocupen las filas de iconos a partir de la segunda; en la
  // vista grande, todo el alto disponible
  const enVista = !!svg.closest("#vista-cuerpo");
  const H = enVista ? Math.max(document.getElementById("vista-cuerpo").clientHeight, 260) : 340 + Math.max(0, nFilas - 1) * FILA;
  svg.style.height = H + "px";
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const hueco = nFilas * FILA + (nFilas ? 6 : 0);
  const tope = BASE + (maxTrack - BASE) * 1.1;
  const maxE = BASE + (tope - BASE) * (H - m.t - m.b) / Math.max(H - m.t - m.b - hueco, 60);
  const fila0 = m.t + hueco - 6;   // línea base del km de la primera fila (la más baja)
  const X = km => m.l + km / total * (W - m.l - m.r), Y = e => H - m.b - (Math.max(e, BASE) - BASE) / (maxE - BASE) * (H - m.t - m.b);
  let s = "";
  const techo = tope;   // las altitudes rotuladas, solo hasta el perfil (no en la fila de iconos)
  const pasoE = PUERTO ? (techo - BASE > 600 ? 100 : 50) : techo > 2600 ? 500 : 250;
  for (let e = BASE; e < techo; e += pasoE)
    s += `<line x1="${m.l}" x2="${W-m.r}" y1="${Y(e)}" y2="${Y(e)}" stroke="#eee"/><text x="${m.l-4}" y="${Y(e)+4}" font-size="19" text-anchor="end" fill="#666">${e}</text>`;
  const pend = PUERTO ? __PEND_PUERTO__ : __PENDIENTES__;
  const colorDe = p => { if (p < 0) return __BAJADA_PUERTO__; for (const [lim, col] of pend) if (p < lim) return col; return pend[pend.length-1][1]; };
  if (PUERTO) {
    // puerto: bloques de la longitud elegida (1 km, 500 m o 200 m) con su pendiente media, como en la ficha
    const KMS = D.track.map(t => t[3]), ELE = D.track.map(t => t[2]);
    const alt = k => { let i = 1; while (i < KMS.length - 1 && KMS[i] < k) i++; const f = Math.max(0, Math.min(1, (k - KMS[i-1]) / Math.max(KMS[i] - KMS[i-1], 1e-9))); return ELE[i-1] + f * (ELE[i] - ELE[i-1]); };
    for (let k0 = 0; k0 < total - 1e-6; k0 += tramoKm) {
      const k1 = Math.min(total, k0 + tramoKm), p = (alt(k1) - alt(k0)) / Math.max((k1 - k0) * 1000, 1) * 100;
      const pts = [[k0, alt(k0)], ...D.track.filter(t => t[3] > k0 && t[3] < k1).map(t => [t[3], t[2]]), [k1, alt(k1)]];
      s += `<path d="M${X(k0)},${Y(BASE)}${pts.map(q => `L${X(q[0])},${Y(q[1])}`).join("")}L${X(k1)},${Y(BASE)}Z" fill="${colorDe(p)}" stroke="#fff" stroke-width="1.2"/>`;
      const ancho = X(k1) - X(k0), txt = p.toFixed(1).replace(".", ",") + " %", yMin = Math.min(alt(k0), alt(k1));
      if (ancho > 22) s += `<text x="${(X(k0) + X(k1)) / 2}" y="${(Y(BASE) + Y(yMin)) / 2}" font-size="${Math.min(17, ancho / 3.2)}" font-weight="700" text-anchor="middle" fill="#222"${ancho < txt.length * 9 ? ` transform="rotate(-90 ${(X(k0) + X(k1)) / 2} ${(Y(BASE) + Y(yMin)) / 2})"` : ""}>${txt}</text>`;
    }
  } else for (let i = 0; i < D.track.length - 1; i++) {
    const a = D.track[i], b = D.track[i+1];
    const p = (b[2] - a[2]) / Math.max((b[3] - a[3]) * 1000, 1) * 100;
    s += `<path d="M${X(a[3])},${Y(BASE)}L${X(a[3])},${Y(a[2])}L${X(b[3])},${Y(b[2])}L${X(b[3])},${Y(BASE)}Z" fill="${colorDe(p)}"/>`;
  }
  s += `<polyline fill="none" stroke="#5a4a1a" stroke-width=".8" points="${D.track.map(t => X(t[3]) + "," + Y(t[2])).join(" ")}"/>`;
  // de noche (4.10): los tramos que se recorren entre el ocaso y el orto, sombreados en gris (con hora de salida)
  if (CON_SALIDA && !PUERTO) {
    const ns = VenBTiempo.noches(D.track, total, km => horaEnKm(res, km));
    for (const [a, b] of ns) s = `<rect x="${X(a)}" y="${m.t}" width="${Math.max(1, X(b) - X(a))}" height="${Y(BASE) - m.t}" fill="#1f2a44" fill-opacity=".16"/>` + s;
    const ln = document.getElementById("leyenda-noche");
    ln.hidden = !ns.length;
    ln.innerHTML = "🌙 Perfil sombreado: de noche (" + ns.map(([a, b]) => `${kmTexto(a)}–${kmTexto(b).slice(3)}, de ${momento(horaEnKm(res, a))} a ${momento(horaEnKm(res, b))}`).join("; ") + ").";
  }
  s += firmePerfil(X, Y(BASE));
  // banda de días
  let ini = 0, d0 = res[0].dia;
  const banda = (a, b, d) => s += `<rect x="${X(a)}" y="${H-m.b+2}" width="${X(b)-X(a)}" height="14" fill="${color(d)}"/>`;
  for (let km = 0; km <= total; km += total / 400) {
    const d = diaDe(horaEnKm(res, km), estado.salida);
    if (d !== d0) { banda(ini, km, d0); ini = km; d0 = d; }
  }
  banda(ini, total, d0);
  if (PUERTO) s = s.replace(/<rect [^>]*height="14"[^>]*\/>/g, "");   // un puerto no tiene días
  // rejilla vertical (cada 10 km; más espaciada en rutas largas) y km rotulados donde caben
  const rej = total <= 300 ? 10 : total <= 1000 ? 50 : 100;
  const rot = [1, 2, 5, 10, 20, 50].map(f => f * rej).find(p => (W - m.l - m.r) * p / total >= 50) || 50 * rej;
  for (let k = rej; k < total; k += rej)
    s += `<line x1="${X(k)}" x2="${X(k)}" y1="${m.t}" y2="${Y(BASE)}" stroke="#000" stroke-opacity=".16" stroke-width="1"/>`;
  for (let k = 0; k <= total; k += rot)
    s += `<text x="${X(k)}" y="${H-8}" font-size="19" text-anchor="middle" fill="#666">${k}</text>`;
  for (const r of res) if (r.control) {
    s += `<line x1="${X(r.km)}" x2="${X(r.km)}" y1="${Y(r.alt)}" y2="${m.t}" stroke="${tarde(r) ? "#c62828" : "#555"}" stroke-width="2.5"/>`
       + `<text x="${X(r.km)+4}" y="${m.t-6}" font-size="19" font-weight="700" fill="#333">${r.control}</text>`;
  }
  // iconos de los puntos (café, puerto, población…) en una fila sobre el perfil, con su km y una línea
  // hasta el eje; si dos se tocan, el segundo sube una fila. La salida y la llegada no llevan: son los extremos.
  conIcono.forEach((r, i) => {
    const x = X(r.km), n = filaDe[i];
    const yk = fila0 - n * FILA, y = yk - 14 - R;
    s += `<g><title>${esc(r.nombre)}</title><line x1="${x}" x2="${x}" y1="${Y(BASE)}" y2="${yk}" stroke="#333" stroke-width="1.2" stroke-dasharray="4 3"/>`
       + `<text x="${x}" y="${yk}" font-size="14" text-anchor="middle" fill="#333" stroke="#fff" stroke-width="4" paint-order="stroke">${kmTexto(r.km)}</text>`
       + `<circle cx="${x}" cy="${y}" r="${R}" fill="#fff" stroke="#333" stroke-width="1.5"/>`
       + `<text x="${x}" y="${y + 1}" font-size="15" text-anchor="middle" dominant-baseline="central">${ICONOS[r.tipo]}</text>`
       + (conNombre ? `<text x="${ladoDe[i] ? x - R - 5 : x + R + 5}" y="${y + 1}" font-size="14" font-weight="600" text-anchor="${ladoDe[i] ? "end" : "start"}" dominant-baseline="central" fill="#333" stroke="#fff" stroke-width="4" paint-order="stroke">${esc(r.nombre)}</text>` : "")
       + `</g>`;
  });
  svg.innerHTML = s;
}

// ---------- tabla
function dibujarTabla(res) {
  const cab = ["", "Lugar", "km", "Tramo", "Alt.", "Asc. tramo", "Asc. total", "% medio"]
    .concat(PUERTO ? [] : ["Vel.", "Parada (min)", "Llegada", "Salida"])
    .concat(CON_LIMITE && !PUERTO ? [OBJETIVO ? "Objetivo" : "Cierre", "Margen", "Apertura"] : []);
  const CLASE = {"Tramo": "c2", "Asc. tramo": "c2", "% medio": "c2", "Vel.": "c2", "Alt.": "c3", "Salida": "c3", "Apertura": "c3"};
  const cls = c => CLASE[c] ? ` class="${CLASE[c]}"` : "";
  let s = "<thead><tr>" + cab.map(c => `<th${cls(c)}>${c}</th>`).join("") + "</tr></thead><tbody>";
  res.forEach((r, i) => {
    const valor = estado.paradas[i] === null ? "" : estado.paradas[i];
    const marcador = r.control ? (r.parada || "") : "";
    s += `<tr class="${r.control ? "ctrl" : ""}"><td class="n">${r.control}</td>
      <td class="n"><span class="dia" style="background:${color(r.dia)}"></span>${icono(r)}${esc(r.nombre)}</td>
      <td>${r.km.toFixed(1)}</td><td class="c2">${r.km_tramo.toFixed(1)}</td><td class="c3">${r.alt.toFixed(0)}</td>
      <td class="c2">${r.asc_tramo.toFixed(0)}</td><td>${r.asc_total.toFixed(0)}</td><td class="c2">${(r.pendiente*100).toFixed(1)}%</td>` + (PUERTO ? "</tr>" : `
      <td class="c2">${r.vel ? r.vel.toFixed(1) : ""}</td>
      <td>${i ? `<input type="number" min="0" step="5" data-i="${i}" value="${valor}" placeholder="${marcador}">` : ""}</td>
      <td>${momento(r.llegada)}${CON_SALIDA && VenBTiempo.esNoche(r.lat, r.lon, r.llegada) ? ' <span title="de noche">🌙</span>' : ""}</td><td class="c3">${momento(r.salida)}</td>` + (!CON_LIMITE ? "</tr>" : `
      <td>${momento(r.cierre)}</td>
      <td class="${r.margen < -TOLERANCIA ? "neg" : "pos"}">${i ? dur(r.margen, true) : ""}</td>
      <td class="c3 ${r.antes ? "neg" : ""}">${r.apertura ? hora(r.apertura) + (r.antes ? " ⚠" : "") : ""}</td></tr>`));
  });
  document.getElementById("tabla").innerHTML = s + "</tbody>";
  document.querySelectorAll("#tabla input").forEach(inp => inp.onchange = e => {
    const v = e.target.value.trim();
    estado.paradas[+e.target.dataset.i] = v === "" ? null : Math.max(0, +v);
    todo();
  });
}

// cifras del resumen en tarjetas: valor grande y qué es debajo
const dato = (valor, etiqueta, clase = "") => `<div class="dato"><b class="${clase}">${valor}</b><span>${etiqueta}</span></div>`;
const basicos = () => dato(D.total_km.toFixed(0) + " km", "distancia") + dato("+" + Math.round(D.total_asc).toLocaleString("es") + " m", "desnivel");
function dibujarResumen(res) {
  const fin = res[res.length - 1];
  const totalMin = (fin.llegada - estado.salida) / 60e3;
  const peor = res.slice(1).filter(r => r.control).reduce((a, b) => b.margen < a.margen ? b : a, fin);
  const dias = [...new Set(res.map(r => r.dia))];
  if (PUERTO) {
    const pend = D.total_km ? (res[res.length - 1].alt - res[0].alt) / (D.total_km * 10) : 0;
    document.getElementById("resumen").innerHTML =
      dato(D.total_km.toFixed(1).replace(".", ",") + " km", "distancia") + dato("+" + Math.round(D.desnivel_puerto || (res[res.length - 1].alt - res[0].alt)).toLocaleString("es") + " m", "desnivel")
      + dato(pend.toFixed(1).replace(".", ",") + " %", "pendiente media");
    document.getElementById("dias").innerHTML = "";
    return;
  }
  if (!CON_SALIDA) {
    document.getElementById("resumen").innerHTML =
      basicos() + dato(dur(totalMin) + " h", "tiempo previsto") + (dias.length > 1 ? dato(dias.length, "días") : "")
       + (CON_LIMITE ? dato(dur(estado.limite * 60) + " h", OBJETIVO ? "objetivo" : "límite")
                       + dato(dur(fin.margen, true) + " h", "margen en el final", fin.margen < -TOLERANCIA ? "neg" : "pos") : "");
    document.getElementById("dias").innerHTML = dias.length > 1 ? dias.map(d => `<span class="chip" style="background:${color(d)}">Día ${d + 1}</span>`).join("") : "";
    return;
  }
  document.getElementById("resumen").innerHTML =
    basicos() + dato(`${fin.llegada.getDate()}/${fin.llegada.getMonth()+1} ${hhmm(fin.llegada)}`, "llegada")
    + dato(dur(totalMin) + " h", "tiempo previsto") + (!CON_LIMITE ? "" :
      dato(dur(fin.margen, true) + " h", "margen en el final", fin.margen < -TOLERANCIA ? "neg" : "pos")
      + dato(dur(peor.margen, true) + " h", `margen mínimo (${esc(peor.control)} ${esc(peor.nombre)})`, peor.margen < -TOLERANCIA ? "neg" : "pos"));
  document.getElementById("dias").innerHTML = dias.map(d => {
    const f = new Date(estado.salida.getFullYear(), estado.salida.getMonth(), estado.salida.getDate() + d);
    return `<span class="chip" style="background:${color(d)}">${f.getDate()} ${MESES_L[f.getMonth()]}</span>`;
  }).join("");
}

function todo() {
  const res = calcular();
  if (!todo.firme) { todo.firme = true; dibujarFirme(); }
  dibujarResumen(res); dibujarMapa(res); dibujarPerfil(res); dibujarTabla(res);
  if (window.VENB_TIEMPO) window.VENB_TIEMPO();      // la previsión ya consultada, con las horas de paso nuevas
}

document.getElementById("titulo").textContent = D.nombre;
document.getElementById("subtitulo").textContent = D.subtitulo || "";
const inSalida = document.getElementById("salida"), inLimite = document.getElementById("limite"), inDefecto = document.getElementById("defecto");
inSalida.value = aLocal(estado.salida); inLimite.value = estado.limite; inDefecto.value = estado.defecto;
inSalida.onchange = () => { if (inSalida.value) { estado.salida = new Date(inSalida.value); todo(); } };
inLimite.onchange = () => { estado.limite = +inLimite.value || estado.limite; todo(); };
inDefecto.onchange = () => { estado.defecto = Math.max(0, +inDefecto.value || 0); todo(); };
window.addEventListener("resize", () => dibujarPerfil(calcular()));
// en la ficha (o sin hora de salida) no hay fecha; en la ficha (o sin límite), tampoco tiempo límite
if (!CON_SALIDA) inSalida.closest("label").hidden = true;
if (!CON_LIMITE) inLimite.closest("label").hidden = true;
// la parada por defecto en los controles solo se muestra en una ruta oficial (con tiempo límite y cierres, no objetivo)
// que tenga controles de paso intermedios; en las demás (y en la ficha para una web) no aparece
if (!(CON_LIMITE && !OBJETIVO && D.puntos.some((p, i) => p.control && i > 0 && i < D.puntos.length - 1))) inDefecto.closest("label").hidden = true;
if (OBJETIVO) document.getElementById("etiqueta-limite").textContent = "Objetivo (h)";
if (!CON_SALIDA) document.getElementById("nota-pie").insertAdjacentHTML("beforeend", "<br>Tiempos en horas:minutos desde la salida, con las paradas previstas; cambia las paradas en la tabla.");
// GPX hecho aquí mismo (la página se comparte suelta, sin servidor): track y puntos como waypoints
document.getElementById("nombres").onchange = () => todo();
document.getElementById("descargar-gpx").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([D.gpx.texto], {type: "application/gpx+xml"}));
  a.download = D.gpx.nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
todo();

// ---------- vista grande: mapa o perfil a toda la ventana (sobre todo para el móvil)
const vista = document.getElementById("vista"), cuerpo = document.getElementById("vista-cuerpo");
const elMapa = document.getElementById("mapa"), elPerfil = document.getElementById("perfil");
const sitio = elMapa.parentNode;
let modoVista = null;
// insertada en otra web (iframe), salvo la capa de pantalla completa de venb-insertar.js (que ya ocupa toda la ventana)
const EN_CAPA = window.self !== window.top && window.name === "venb-pantalla";
const ENMARCADA = window.self !== window.top && !EN_CAPA;
let vistaDeCapa = false;     // abierta por venb-insertar.js directamente en el mapa o el perfil: «Volver» cierra la capa
// Pantalla completa desde un iframe: la pide a la página que la contiene (venb-insertar.js la abre en una capa, sin
// pestaña nueva; «atrás» la cierra). Si no responde (un venb-insertar.js anterior o ninguno), en una pestaña nueva.
let capaOk = false;
window.addEventListener("message", e => { if (e.source === window.parent && e.data && e.data.tipo === "venb-ruta" && e.data.abierta) capaOk = true; });
function pantallaCompleta(vista) {
  capaOk = false;
  window.parent.postMessage({ tipo: "venb-ruta", version: 1, abrir: "pantalla", vista: vista || "" }, "*");
  setTimeout(() => { if (!capaOk) window.open(location.href.split("#")[0] + (vista ? "#" + vista : ""), "_blank", "noopener"); }, 400);
}
function colocar(m) {
  // vuelve a su sitio lo que no se ve y pone en la vista lo que toca
  sitio.insertBefore(elMapa, sitio.firstChild);
  sitio.appendChild(elPerfil);
  elPerfil.style.height = "";
  if (m) cuerpo.appendChild(m === "mapa" ? elMapa : elPerfil);
}
function abrirVista(m, apilar = true) {
  if (ENMARCADA) { pantallaCompleta(m); return; }
  modoVista = m;
  vista.hidden = false; document.body.classList.add("con-vista");
  colocar(m);
  document.getElementById("vista-cambiar").textContent = m === "mapa" ? "⛰ Perfil" : "🗺 Mapa";
  if (apilar) history.pushState({ venbVista: m }, "", "#" + m);
  if (m === "mapa") { mapa.invalidateSize(); mapa.fitBounds(L.latLngBounds(TRAZO.map(t => [t[0], t[1]])), { padding: [20, 20] }); }
  else dibujarPerfil(calcular());
}
function cerrarVista(desdeHistorial = false) {
  if (!modoVista) return;
  if (vistaDeCapa && !desdeHistorial) { window.parent.postMessage({ tipo: "venb-ruta", version: 1, cerrar: "pantalla" }, "*"); return; }
  modoVista = null;
  vista.hidden = true; document.body.classList.remove("con-vista");
  colocar(null);
  mapa.invalidateSize(); dibujarPerfil(calcular());
  if (!desdeHistorial && history.state && history.state.venbVista) history.back();
}
document.getElementById("ver-grande").onclick = () => abrirVista("mapa");
document.getElementById("vista-volver").onclick = () => cerrarVista();
document.getElementById("vista-cambiar").onclick = () => {
  const otro = modoVista === "mapa" ? "perfil" : "mapa";
  history.replaceState({ venbVista: otro }, "", "#" + otro);
  abrirVista(otro, false);
};
window.addEventListener("popstate", e => {
  const m = e.state && e.state.venbVista;
  if (m) abrirVista(m, false); else cerrarVista(true);
});
window.addEventListener("resize", () => { if (modoVista === "perfil") dibujarPerfil(calcular()); });
// abierta con #mapa o #perfil (desde un iframe, o al volver): la vista directamente; «atrás» la cierra sin salir
if (!ENMARCADA && ["#mapa", "#perfil"].includes(location.hash)) {
  const m = location.hash.slice(1);
  history.replaceState(null, "", location.href.split("#")[0]);
  vistaDeCapa = EN_CAPA;
  abrirVista(m, !EN_CAPA);     // en la capa, «atrás» ya la cierra (la entrada del historial es de la página que la contiene)
}

// ---------- infografía en PDF: la del plan original (no se puede rehacer aquí); si cambiaste algo, se avisa antes
const vMedia = (() => {
  const res = calcular(), fin = res[res.length - 1];
  const mov = (fin.llegada - estado.salida) / 36e5 - res.reduce((a, r) => a + (r.parada || 0), 0) / 60;
  return mov > 0 ? D.total_km / mov : 0;
})();
const original = { salida: +estado.salida, limite: estado.limite, defecto: estado.defecto, paradas: estado.paradas.slice() };
const cambiado = () => estado.paradas.some((v, i) => v !== original.paradas[i])
  || (!FICHA && (+estado.salida !== original.salida || estado.limite !== original.limite || estado.defecto !== original.defecto));
function abrirPDF() {
  if (cambiado() && !confirm(`La infografía muestra el plan original (media de ${vMedia.toFixed(1).replace(".", ",")} km/h y las paradas previstas); `
      + "tus cambios de esta página no están en ella. Para tenerlos en papel, usa «Imprimir mi versión».\n\n¿Abrir la infografía?")) return;
  window.open(D.infografia, "_blank", "noopener");
}
if (D.infografia) {
  document.getElementById("abrir-pdf").hidden = false;
  document.getElementById("vista-pdf").hidden = false;
  document.getElementById("abrir-pdf").onclick = abrirPDF;
  document.getElementById("vista-pdf").onclick = abrirPDF;
}
if (D.ficha_club) {
  document.getElementById("abrir-ficha").hidden = false;
  document.getElementById("abrir-ficha").onclick = () => window.open(D.ficha_club, "_blank", "noopener");
}
if (D.ficha_basica) {
  document.getElementById("abrir-basica").hidden = false;
  document.getElementById("abrir-basica").onclick = () => window.open(D.ficha_basica, "_blank", "noopener");
}

// ---------- imprimir mi versión (window.print: en el diálogo, «Guardar como PDF»)
document.getElementById("imprimir").onclick = () => window.print();
window.addEventListener("beforeprint", () => {
  cerrarVista();
  const res = calcular(), fin = res[res.length - 1];
  document.getElementById("impreso").textContent = (CON_SALIDA ? `Salida ${estado.salida.toLocaleString("es", { dateStyle: "short", timeStyle: "short" })} · ` : "")
    + `tiempo previsto ${dur((fin.llegada - estado.salida) / 60e3)} h` + (cambiado() ? " · con los cambios hechos en la página" : "");
  mapa.invalidateSize(); mapa.fitBounds(L.latLngBounds(TRAZO.map(t => [t[0], t[1]])), { padding: [10, 10] });
});
window.addEventListener("afterprint", () => { mapa.invalidateSize(); dibujarPerfil(calcular()); });

// ---------- tiempo previsto a tu paso (Open-Meteo), a demanda: la consulta sale del navegador de quien mira la página.
// En la ficha (sin fecha) se elige aquí la salida; los tiempos de paso son los de la página (salida, paradas y velocidad).
if (!PUERTO) {
  document.getElementById("tiempo").hidden = false;
  const inT = document.getElementById("tiempo-salida"), out = document.getElementById("tiempo-res");
  if (CON_SALIDA) inT.closest("label").hidden = true;
  else { const m = new Date(Date.now() + 864e5); m.setHours(8, 0, 0, 0); inT.value = aLocal(m); }
  const horaEnKm = () => {
    const res = calcular(), base = CON_SALIDA ? estado.salida : new Date(inT.value), ks = [], ts = [];
    res.forEach(r => { ks.push(r.km); ts.push(r.llegada - estado.salida); if (r.salida > r.llegada) { ks.push(r.km); ts.push(r.salida - estado.salida); } });
    return k => {
      let i = 0;
      while (i < ks.length - 2 && ks[i + 1] <= k) i++;
      const f = ks[i + 1] > ks[i] ? Math.max(0, Math.min(1, (k - ks[i]) / (ks[i + 1] - ks[i]))) : 1;
      return new Date(+base + ts[i] + (ts[i + 1] - ts[i]) * f);
    };
  };
  let consultada = false, espera = null;
  async function consultarTiempo() {
    if (!CON_SALIDA && !inT.value) { out.innerHTML = '<p class="tiempo-aviso">Elige la fecha y la hora de salida.</p>'; return; }
    const pts = VenBTiempo.puntos(D.track, D.total_km, horaEnKm()), imp = VenBTiempo.impedimento(pts);
    if (imp) { out.innerHTML = `<p class="tiempo-aviso">${imp}</p>`; return; }
    out.innerHTML = '<p class="suave">Consultando la previsión…</p>';
    try { PREVISION = await VenBTiempo.consultar(pts); out.innerHTML = VenBTiempo.html(PREVISION); consultada = true; pintarViento(); }
    catch (e) { out.innerHTML = `<p class="tiempo-aviso">No se ha podido consultar la previsión (${esc(e.message || e)}). Comprueba la conexión e inténtalo de nuevo.</p>`; }
  }
  // viento sobre el mapa (4.10): flechas a la hora de paso, más grandes cuanto más fuerte, color según la marcha
  const cajaViento = document.getElementById("ver-viento");
  function pintarViento() {
    grupoViento.clearLayers();
    document.getElementById("leyenda-viento").hidden = !PREVISION || !cajaViento.checked;
    document.getElementById("caja-viento").hidden = !PREVISION;
    if (PREVISION && cajaViento.checked) VenBTiempo.flechasViento(PREVISION, grupoViento, p => L.popup({ maxWidth: 320 }).setLatLng([p.lat, p.lon])
      .setContent(`<div class="caja-extra"><b>km ${p.km.toFixed(1).replace(".", ",")}</b></div>` + extra(p.lat, p.lon, p.km)).openOn(mapa));
  }
  cajaViento.onchange = pintarViento;
  document.getElementById("tiempo-ver").onclick = consultarTiempo;
  inT.onchange = () => { if (consultada) consultarTiempo(); };
  window.VENB_TIEMPO = () => { if (consultada) { clearTimeout(espera); espera = setTimeout(consultarTiempo, 800); } };
  // con horario y salida dentro del alcance de la previsión, se consulta sola al abrir la página (las ventanas del
  // mapa la enseñan); sin conexión o fuera de plazo, no se insiste
  if (CON_SALIDA && !VenBTiempo.impedimento(VenBTiempo.puntos(D.track, D.total_km, horaEnKm()))) consultarTiempo();
}

// ---------- llevar en el móvil (VenB móvil): en el móvil, botón que abre la aplicación y le pasa la ruta; en el
// ordenador, un código QR de ESTA página (en el móvil se pulsa aquí el botón). Desde la 4.02 la ruta viaja de la página a
// la aplicación con postMessage, sin que la aplicación tenga que leer nada de esta web (sirve en cualquier alojamiento,
// sin .htaccess). Protocolo con versión: la aplicación, abierta con ?recibir=1, avisa {tipo: "venb-app", version: 1,
// estado: "lista"}; la página responde {tipo: "venb-datos-ruta", version: 1, datos, video}; la aplicación confirma "recibida".
// En vivirenbici.es (la misma web que la aplicación), el enlace directo ?ruta=. Siempre, el archivo .venb.json por si acaso.
const ORIGEN_APP = APP && APP.base ? new URL(APP.base).origin : null;
const datosMovil = () => { const d = Object.assign({}, D, { ficha: FICHA }); delete d.gpx; return d; };
// El vídeo animado (4.32) va con la ruta: la aplicación no puede leerlo de otra web, así que lo lee esta página, al abrir
// el diálogo. null: la ruta no tiene; undefined: no se ha podido leer (la ruta se envía igual).
let videoMovil = null;
function leerVideo() {
  if (videoMovil) return videoMovil;
  if (!APP.video) return videoMovil = Promise.resolve(null);
  const leer = fetch(APP.video).then(r => r.ok ? r.arrayBuffer() : r.status === 404 ? null : undefined).catch(() => undefined);
  return videoMovil = Promise.race([leer, new Promise(si => setTimeout(si, 10000))]);
}
function enviarAlMovil() {
  const nota = document.getElementById("movil-envio");
  if (APP.url && APP.url.includes("?ruta=")) { window.open(APP.url, "_blank"); return; }
  // 4.33: va también la dirección de ruta.json, por si el móvil abre la aplicación instalada sin relación con esta página
  const datos = /^https?:$/.test(location.protocol) ? "&url=" + encodeURIComponent(new URL("ruta.json", location.href.split(/[?#]/)[0]).href) : "";
  const w = window.open(APP.base + "?recibir=1" + datos, "_blank");
  if (!w) { nota.textContent = "El navegador no ha dejado abrir la aplicación. Usa «Descarga el archivo de la ruta», aquí abajo."; nota.hidden = false; return; }
  nota.textContent = "Abriendo VenB móvil… (con poca cobertura puede tardar un poco)"; nota.hidden = false;
  let enviada = false, enviando = false;
  const video = leerVideo();
  const oir = e => {
    if (e.source !== w || e.origin !== ORIGEN_APP || !e.data || e.data.tipo !== "venb-app" || e.data.version !== 1) return;
    if (e.data.estado === "lista" && !enviada && !enviando) {
      enviando = true;
      video.then(v => { w.postMessage({ tipo: "venb-datos-ruta", version: 1, datos: datosMovil(), video: v }, ORIGEN_APP); enviando = false; });
    } else if (e.data.estado === "recibida") {
      enviada = true; window.removeEventListener("message", oir);
      nota.textContent = "✓ Ruta enviada a VenB móvil: guárdala allí.";
    }
  };
  window.addEventListener("message", oir);
  setTimeout(() => {
    if (enviada) return;
    window.removeEventListener("message", oir);
    nota.innerHTML = "Si la ruta no ha salido en la aplicación, usa «Descarga el archivo de la ruta», aquí abajo.";
  }, 30000);
}
if (APP && APP.base) {
  const b = document.getElementById("llevar");
  b.hidden = false;
  document.getElementById("acciones-sup").hidden = false;
  const abrirDialogo = () => {
    const movil = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 820;
    document.getElementById("movil-tel").hidden = !movil;
    document.getElementById("movil-pc").hidden = movil;
    document.getElementById("movil-envio").hidden = true;
    document.getElementById("movil-qr").innerHTML = APP.qr || "";
    document.getElementById("movil-url").textContent = APP.qr ? (APP.pagina || "") : "Abre esta página en el móvil y pulsa «Llevar en el móvil».";
    if (movil && !(APP.url && APP.url.includes("?ruta="))) leerVideo();
    document.getElementById("movil").showModal();
  };
  b.onclick = abrirDialogo;
  document.getElementById("movil-abrir").onclick = e => { e.preventDefault(); enviarAlMovil(); };
  // el QR del ordenador lleva a esta página con #llevar: se abre ya el diálogo (el botón debe pulsarse: abrir otra ventana lo exige)
  if (location.hash === "#llevar") { history.replaceState(null, "", location.href.split("#")[0]); abrirDialogo(); }
  document.getElementById("movil-archivo").onclick = e => {
    e.preventDefault();
    const datos = datosMovil();
    const nombre = (D.nombre || "ruta").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ruta";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(datos)], { type: "application/json" }));
    a.download = nombre + ".venb.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
}
// Insertada en otra web (iframe): envía su altura a la página que la contiene; venb-insertar.js (cargado en esa página)
// ajusta el iframe y no hay desplazamiento dentro. Formato fijo y con versión: {tipo: "venb-ruta", version: 1, altura};
// si venb-insertar.js carga después, pide la altura con {tipo: "venb-ruta", version: 1, pedir: "altura"}.
// Sin venb-insertar.js, el mensaje no hace nada.
// Abierta suelta desde otra página (un enlace del blog que la abre en una pestaña nueva): botón para volver a esa página,
// sobre todo en el móvil, donde no se ven las pestañas
if (window.self === window.top && document.referrer) {
  try {
    const ref = new URL(document.referrer);
    if (ref.href.split("#")[0] !== location.href.split("#")[0]) {
      const v = document.createElement("button");
      v.type = "button"; v.className = "boton secundario";
      v.innerHTML = `<span aria-hidden="true">←</span> Volver a ${esc(ref.hostname.replace(/^www\./, ""))}`;
      v.title = "Vuelve a la página desde la que abriste la ruta";
      // con historial, atrás; abierta en una pestaña nueva (sin historial), se cierra y se vuelve a la pestaña de la que
      // vino, que sigue donde estaba; si el navegador no deja cerrarla, a la página de origen
      v.onclick = () => {
        if (history.length > 1) { history.back(); return; }
        window.close();
        setTimeout(() => { location.href = document.referrer; }, 300);
      };
      const sup = document.getElementById("acciones-sup");
      sup.prepend(v); sup.hidden = false;
    }
  } catch (e) { /* referrer no válido: sin botón */ }
}
if (ENMARCADA) {
  document.documentElement.classList.add("insertada");
  // en un blog con barra lateral el iframe queda estrecho: la ruta a pantalla completa, sobre la misma página
  const grande = document.createElement("button");
  grande.type = "button"; grande.className = "boton secundario";
  grande.innerHTML = '<span aria-hidden="true">⛶</span> Ver a pantalla completa'; grande.title = "La ruta a toda la pantalla; «Volver» o «atrás» la cierran";
  grande.onclick = () => pantallaCompleta("");
  document.getElementById("acciones").appendChild(grande);
  let ultima = 0;
  const avisar = () => {
    const h = Math.ceil(document.documentElement.scrollHeight);
    if (Math.abs(h - ultima) > 2) { ultima = h; window.parent.postMessage({tipo: "venb-ruta", version: 1, altura: h}, "*"); }
  };
  new ResizeObserver(avisar).observe(document.body);
  window.addEventListener("load", avisar);
  // venb-insertar.js puede cargarse después que la ruta: al cargar, pide la altura y aquí se vuelve a enviar
  window.addEventListener("message", e => {
    if (e.source === window.parent && e.data && e.data.tipo === "venb-ruta" && e.data.pedir === "altura") { ultima = 0; avisar(); }
  });
  avisar();
}
</script>
</body>
</html>
"""


def _logo_b64(ruta, alto=160):
    """PNG incrustable (data URL), reducido a `alto` px: los originales de los clubes pueden ser enormes."""
    import base64
    import io
    from PIL import Image
    im = Image.open(ruta).convert("RGBA")
    if im.height > alto:
        im = im.resize((max(1, round(im.width * alto / im.height)), alto), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def _marca_html(proyecto, datos=False):
    """(cabecera, pie): el promotor (club de VenB Rutas o marca propia de Ajustes) destacado arriba, con su nombre y un
    botón a su web; el crédito de VenB / Vivir en bici, discreto, al pie. Sin promotor, la cabecera queda vacía."""
    import html as h
    import re
    from pathlib import Path
    marca = proyecto.seccion("marca")
    club = marca.get("club")
    if club:
        nombre, web, logos = club.get("nombre") or "", club.get("web") or "", list(club.get("logos") or [])
    else:
        texto = marca.get("texto") or " - ".join(t for t in (marca.get("nombre"), marca.get("web")) if t)
        logos = []
        if marca.get("logo"):
            ruta = Path(marca["logo"])
            logos = [ruta if ruta.is_absolute() else proyecto.base / ruta]
        m = re.search(r"https?://\S+", texto)
        web = m.group(0) if m else ""
        nombre = re.sub(r"\s*[-·|]\s*$", "", texto.replace(web, "")).strip() if web else texto.strip()
        if "vivirenbici" in texto.lower() or "vivir en bici" in texto.lower():
            nombre, web, logos = "", "", []      # la marca de VenB no es un promotor: va al pie
    partes = []
    imgs = "".join(f'<img src="{_logo_b64(r)}" alt="">' for r in logos if Path(r).exists())
    if imgs:
        partes.append(f'<div class="promotor-logos">{imgs}</div>')
    if nombre or web:
        dominio = re.sub(r"^https?://(www\.)?", "", web).rstrip("/")
        enlace = (f'<a class="promotor-web" href="{h.escape(web)}" target="_blank" rel="noopener" '
                  f'title="Abre la web en una pestaña nueva">{h.escape(dominio)} <span aria-hidden="true">↗</span></a>') if web else ""
        partes.append(f'<div class="promotor-texto"><div class="promotor-nombre">{h.escape(nombre or dominio)}</div>{enlace}</div>')
    cabecera = f'<div class="promotor">{"".join(partes)}</div>' if partes else ""
    if datos:     # el promotor para VenB móvil (ruta.json): nombre, web y su primer logotipo, pequeño
        ok = [r for r in logos if Path(r).exists()]
        return {"nombre": nombre, "web": web, "logo": _logo_b64(ok[0], 96) if ok else None} if (nombre or web or ok) else None
    pie = ('<div class="credito"><a href="https://www.vivirenbici.es" target="_blank" rel="noopener">'
           f'<img src="{_logo_b64(Path(__file__).parent / "recursos" / "logo_marca.png", 48)}" alt="">'
           'Ruta preparada con VenB · vivirenbici.es</a></div>')
    return cabecera, pie


def _base(tr):
    """Mapa base inicial: el topográfico del IGN si cubre todo el track (solo España); si no, OpenTopoMap."""
    from .teselas import a_mercator, cubre
    try:
        return "ign_mtn" if cubre("ign_mtn", 11, *a_mercator(tr.lon, tr.lat)) else "topo"
    except Exception:
        return "topo"


def _mayus(texto, fichero=False):
    """MAYÚSCULAS sin tildes (como en los GPX de Garmin Connect); la Ñ se conserva salvo en nombres de fichero."""
    import unicodedata
    t = str(texto).upper().replace("Ñ", "\0")
    t = "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn")
    t = t.replace("\0", "N" if fichero else "Ñ")
    if fichero:
        t = re.sub(r"[^A-Z0-9]+", "_", t).strip("_")
    return re.sub(r"\s+", " ", t).strip()


def _trazo(tr):
    """Puntos para dibujar el track en el mapa interactivo: [[lat, lon, km]]. Los del GPX original
    simplificados a 1,5 m (antes, uno cada 250 m: las curvas salían cortadas en recta)."""
    idx = tr.trazado(1.5)
    if idx is None:   # track sin los puntos originales: el remuestreado cada 25 m
        from .datos import simplificar
        lat, lon, km = tr.lat, tr.lon, tr.km
        idx = simplificar(lat, lon, 1.5)
    else:
        lat, lon, km = tr.orig_lat, tr.orig_lon, tr.orig_km
    return [[round(float(lat[i]), 6), round(float(lon[i]), 6), round(float(km[i]), 3)] for i in idx]


def _puntos_gpx(tr):
    """Track del GPX descargable: los vértices del GPX original (simplificados a 1,5 m) más un punto cada
    25 m, para que la geometría sea la del original y el perfil de altitud conserve su detalle."""
    if tr.orig_lat is None:
        return tr.lat, tr.lon, tr.ele, tr.km
    idx = tr.trazado(1.5)
    km = np.r_[tr.km, tr.orig_km[idx]]
    lat, lon = np.r_[tr.lat, tr.orig_lat[idx]], np.r_[tr.lon, tr.orig_lon[idx]]
    orden = np.argsort(km, kind="stable")
    km, lat, lon = km[orden], lat[orden], lon[orden]
    # fuera duplicados (mismo km y posición, p. ej. el primer y el último punto)
    nuevo = np.r_[True, (np.diff(km) > 1e-6) | (np.abs(np.diff(lat)) > 1e-7) | (np.abs(np.diff(lon)) > 1e-7)]
    km, lat, lon = km[nuevo], lat[nuevo], lon[nuevo]
    return lat, lon, np.interp(km, tr.km, tr.ele), km


def gpx_waypoints(proyecto, plan):
    """(nombre de fichero, texto) del GPX de la ruta con todos sus puntos (los de la hoja y los añadidos a mano)
    como waypoints con los tipos del creador de rutas de Garmin Connect: CHECKPOINT en los controles,
    SEGMENT START / SEGMENT END en la salida y la llegada y GENERIC en el resto. Nombre: BRM200_SALIDA_WP.gpx."""
    from xml.sax.saxutils import escape
    regla = proyecto.cfg.get("regla") or {}
    if regla.get("distancia"):
        prefijo = f"{regla.get('prefijo', 'BRM')}{regla['distancia']}"
    else:
        prefijo = f"RUTA{plan.total_km:.0f}"
    pts = plan.puntos
    nombre = f"{prefijo}_{_mayus(pts[0].nombre, fichero=True) or 'SALIDA'}_WP.gpx"
    wpts = []
    for i, p in enumerate(pts):
        if p.lat is None or p.lon is None:
            continue
        tipo = ("SEGMENT START" if i == 0 else "SEGMENT END" if i == len(pts) - 1
                else "CHECKPOINT" if p.es_control else "GENERIC")
        texto = _mayus(p.nombre)
        if p.es_control and p.control:
            texto = f"{p.control}_{texto}"
        wpts.append(f'  <wpt lat="{p.lat:.6f}" lon="{p.lon:.6f}"><ele>{p.alt:.1f}</ele><name>{escape(texto)}</name>'
                    f"<type>{tipo}</type></wpt>")
    lat, lon, ele, _ = _puntos_gpx(plan.track)
    trk = "\n".join(f'      <trkpt lat="{a:.6f}" lon="{b:.6f}"><ele>{c:.1f}</ele></trkpt>'
                    for a, b, c in zip(lat, lon, ele))
    titulo = escape(nombre[:-4])
    texto = ('<?xml version="1.0" encoding="UTF-8"?>\n'
             '<gpx version="1.1" creator="VenB" xmlns="http://www.topografix.com/GPX/1/1">\n'
             f"  <metadata><name>{titulo}</name></metadata>\n" + "\n".join(wpts) +
             f"\n  <trk><name>{titulo}</name>\n    <trkseg>\n{trk}\n    </trkseg>\n  </trk>\n</gpx>\n")
    return nombre, texto


def generar_gpx(proyecto, plan):
    """Escribe el GPX con waypoints en la carpeta de salida y devuelve su ruta."""
    nombre, texto = gpx_waypoints(proyecto, plan)
    ruta = proyecto.salida_dir / nombre
    ruta.write_text(texto, encoding="utf-8")
    return ruta


FICHA_PDF = "ficha_club.pdf"                 # ficha «versión club», junto a la página (enlace relativo)
BASICA_PDF = "ficha_basica.pdf"              # ficha básica (4.24), que se genera con la de club
PDF_COMPLETA = "infografia_completa.pdf"     # varias hojas de infografía, en un solo PDF para la página interactiva


def _pdf_infografia(carpeta):
    """Nombre del PDF de la infografía junto a la página (enlace relativo), o None si no se generó. Con varias hojas,
    las une en PDF_COMPLETA. El PDF no va dentro del HTML: pesa varios MB."""
    pdfs = sorted(p for p in carpeta.glob("infografia_*.pdf") if p.name != PDF_COMPLETA)
    if not pdfs:
        return None
    if len(pdfs) == 1:
        return pdfs[0].name
    try:
        import pypdfium2 as pdfium
        doc = pdfium.PdfDocument.new()
        for p in pdfs:
            src = pdfium.PdfDocument(str(p))
            doc.import_pages(src)
        doc.save(str(carpeta / PDF_COMPLETA))
        return PDF_COMPLETA
    except Exception:
        return pdfs[0].name


def generar(proyecto, plan):
    tr = plan.track
    # perfil: un punto cada ~250 m; en un puerto, cada ~25 m (bloques de 200 m)
    paso = max(1, int(round((0.025 if getattr(plan, "puerto", None) else 0.25) / (tr.km[1] - tr.km[0]))))
    idx = np.r_[np.arange(0, len(tr.km), paso), len(tr.km) - 1]
    track = [[round(float(tr.lat[i]), 5), round(float(tr.lon[i]), 5), round(float(tr.ele[i]), 1),
              round(float(tr.km[i]), 3)] for i in idx]
    cfg_paradas = dict(proyecto.seccion("paradas"))
    defecto = cfg_paradas.pop("por_defecto_min", 0)
    puntos = []
    for i, p in enumerate(plan.puntos):
        es_defecto = p.es_control and i < len(plan.puntos) - 1 and p.parada_min == defecto
        puntos.append({
            "nombre": p.nombre, "control": p.control, "destacado": p.destacado,
            "km": round(p.km, 3), "km_tramo": round(p.km_tramo, 3), "lat": p.lat, "lon": p.lon,
            "alt": round(p.alt, 1), "asc_tramo": round(p.asc_tramo, 1), "asc_total": round(p.asc_total, 1),
            "pendiente": p.pendiente, "tipo": p.tipo_parada,
            # null = usa la parada por defecto (editable en la página)
            "parada": None if (es_defecto or (not p.es_control and not p.parada_min)) else p.parada_min,
            "cierre_hoja": p.cierre_hoja.isoformat() if p.cierre_hoja and "cierre_rm_h" not in p.extra else None,
            "apertura_hoja": p.apertura_hoja.isoformat() if p.apertura_hoja and "apertura_rm_h" not in p.extra else None,
            # reglas de Randonneurs Mondiaux: horas desde la salida, que se puede cambiar en la página
            "cierre_h": p.extra.get("cierre_rm_h"), "apertura_h": p.extra.get("apertura_rm_h"),
        })
    datos = {"nombre": plan.nombre, "subtitulo": proyecto.cfg.get("subtitulo", ""),
             "salida": plan.salida.isoformat(), "limite_h": plan.limite_h, "parada_defecto": defecto,
             "horario": getattr(plan, "horario", {"salida": True, "limite": True}),
             "puerto": bool(getattr(plan, "puerto", None)),
             "desnivel_puerto": (getattr(plan, "puerto", None) or {}).get("desnivel"),
             "tramo_km": (getattr(plan, "puerto", None) or {}).get("paso_bloques"),
             "total_km": plan.total_km, "total_asc": plan.total_asc, "track": track, "puntos": puntos,
             "trazo": _trazo(tr),   # geometría del mapa; "track" (cada ~250 m) queda para el perfil
             "velocidades": plan.velocidades, "base": _base(tr),
             # «Descargar GPX»: el mismo fichero que genera el Planificador (track completo y waypoints)
             "gpx": dict(zip(("nombre", "texto"), gpx_waypoints(proyecto, plan)))}
    # firme (4.10): asfalto o tierra según OpenStreetMap (sin conexión o con el servidor caído, sin firme)
    if not getattr(plan, "puerto", None):
        try:
            from .firme import calcular as calcular_firme
            datos["firme"] = calcular_firme(tr)
        except Exception as e:
            print(f"  aviso: no se pudo consultar el firme en OpenStreetMap ({e})")
    datos["infografia"] = _pdf_infografia(proyecto.salida_dir)
    # ficha «versión club» (4.19): se genera antes que esta página; la carpeta de salida se vacía en cada generación
    datos["ficha_club"] = FICHA_PDF if (proyecto.salida_dir / FICHA_PDF).is_file() else None
    datos["ficha_basica"] = BASICA_PDF if (proyecto.salida_dir / BASICA_PDF).is_file() else None
    datos["promotor"] = _marca_html(proyecto, datos=True)
    import html as h
    # "</" escapado: un nombre de la hoja no puede cerrar el <script> que lleva los datos
    cabecera, pie = _marca_html(proyecto)
    html = (PLANTILLA.replace("__TITULO__", h.escape(plan.nombre))
            .replace("__MARCA__", cabecera).replace("__CREDITO__", pie)
            .replace("__DATOS__", json.dumps(datos, ensure_ascii=False).replace("</", "<\\/"))
            .replace("__COLORES__", json.dumps(E.COLORES_DIA))
            .replace("__ICONOS__", json.dumps(E.ICONOS, ensure_ascii=False))
            .replace("__PENDIENTES__", json.dumps(E.COLORES_PENDIENTE))
            .replace("__PEND_PUERTO__", json.dumps(E.COLORES_PENDIENTE_PUERTO))
            .replace("__BAJADA_PUERTO__", json.dumps(E.BAJADA_PUERTO))
            .replace("__TIEMPO_JS__", (Path(__file__).parent / "tiempo.js").read_text(encoding="utf-8")
                         .replace('"use strict";\n', "").replace("</", "<\\/")))
    ruta = proyecto.salida_dir / "ruta_interactiva.html"
    ruta.write_text(html, encoding="utf-8")
    return ruta
