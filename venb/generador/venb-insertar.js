/* VenB: rutas insertadas en otra web (iframe con class="venb-ruta").
 *
 * La página de cada ruta (generada por VenB) envía su altura con postMessage cada vez que cambia:
 *   {tipo: "venb-ruta", version: 1, altura: <px>}
 * Como la ruta puede cargarse antes que este script (y su primer aviso perderse), al cargar se la pide a cada iframe:
 *   {tipo: "venb-ruta", version: 1, pedir: "altura"}
 * Este script, cargado una vez en la página que contiene los iframes, ajusta cada iframe a la altura de su ruta,
 * así no hay desplazamiento dentro del iframe. Sin este script, el iframe conserva el alto que tenga en su estilo.
 *
 * Se sube una sola vez a la carpeta de rutas de la web (junto a las carpetas de cada ruta) y se carga con
 *   <script src="https://tu-web/rutas/venb-insertar.js" defer></script>
 * Cada versión de VenB trae la última: basta con sustituir este fichero; la página de la web no cambia.
 * Solo acepta mensajes de sus propios iframes y solo cambia la altura, entre un mínimo y un máximo.
 *
 * Pantalla completa (versión 2, VenB 4.00): la ruta pide {tipo: "venb-ruta", version: 1, abrir: "pantalla", vista: "mapa"|"perfil"|""}
 * y este script la abre en una capa sobre esta misma página (sin pestaña nueva), con «✕ Volver a la página»; el botón
 * «atrás» del navegador o del móvil también la cierra. Responde {tipo: "venb-ruta", abierta: true}; si la ruta no
 * recibe respuesta (página con un venb-insertar.js anterior), la abre en una pestaña nueva.
 *
 * Autor: José A. Jiménez (VenB, vivirenbici.es). Licencia CC BY-NC-SA 4.0.
 */
(function () {
  "use strict";
  if (window.venbInsertar) return;            // cargado más de una vez en la misma página: basta con una
  var MIN = 300, MAX = 20000;
  window.venbInsertar = {version: 2};
  var capa = null;

  function cerrar(desdeHistorial) {
    if (!capa) return;
    capa.parentNode.removeChild(capa);
    capa = null;
    document.documentElement.style.overflow = "";
    if (!desdeHistorial && history.state && history.state.venbPantalla) history.back();
  }

  function abrir(src, conBarra) {
    if (capa) cerrar(true);
    capa = document.createElement("div");
    capa.setAttribute("role", "dialog");
    capa.setAttribute("aria-label", "Ruta a pantalla completa");
    capa.style.cssText = "position:fixed;inset:0;z-index:2147483000;background:#fff;display:flex;flex-direction:column";
    var barra = document.createElement("div");
    barra.style.cssText = "display:flex;align-items:center;padding:8px;padding-top:calc(8px + env(safe-area-inset-top));background:#1f2328";
    var volver = document.createElement("button");
    volver.type = "button";
    volver.textContent = "✕ Volver a la página";
    volver.style.cssText = "min-height:48px;padding:0 18px;border:0;border-radius:10px;background:#2c5aa0;color:#fff;font:600 18px/1 system-ui,sans-serif;cursor:pointer";
    volver.onclick = function () { cerrar(false); };
    barra.appendChild(volver);
    var marco = document.createElement("iframe");
    marco.name = "venb-pantalla";       // la ruta sabe así que ya está a pantalla completa
    marco.src = src;
    marco.title = "Ruta";
    marco.setAttribute("allow", "fullscreen");
    marco.style.cssText = "flex:1;width:100%;border:0";
    if (conBarra) capa.appendChild(barra);      // con el mapa o el perfil, la ruta pone su propio «✕ Volver»
    capa.appendChild(marco);
    document.body.appendChild(capa);
    document.documentElement.style.overflow = "hidden";
    history.pushState({venbPantalla: true}, "");
    if (conBarra) volver.focus();
  }

  window.addEventListener("popstate", function () { if (capa) cerrar(true); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && capa) cerrar(false); });

  window.addEventListener("message", function (e) {
    var d = e.data;
    if (!d || d.tipo !== "venb-ruta") return;
    if (d.cerrar === "pantalla") {          // «✕ Volver» de la ruta abierta en la capa
      if (capa && capa.querySelector("iframe").contentWindow === e.source) cerrar(false);
      return;
    }
    if (d.abrir === "pantalla") {
      var ms = document.querySelectorAll("iframe.venb-ruta");
      for (var j = 0; j < ms.length; j++) {
        if (ms[j].contentWindow === e.source) {
          var base = ms[j].src.split("#")[0];
          var vista = d.vista === "mapa" || d.vista === "perfil";
          abrir(base + (vista ? "#" + d.vista : ""), !vista);
          e.source.postMessage({tipo: "venb-ruta", version: 1, abierta: true}, "*");
          return;
        }
      }
      return;
    }
    if (typeof d.altura !== "number") return;
    var marcos = document.querySelectorAll("iframe.venb-ruta");
    for (var i = 0; i < marcos.length; i++) {
      if (marcos[i].contentWindow === e.source) {
        var h = Math.round(Math.min(MAX, Math.max(MIN, d.altura)));
        marcos[i].style.height = h + "px";
        return;
      }
    }
  });

  function pedirAlturas() {
    var marcos = document.querySelectorAll("iframe.venb-ruta");
    for (var i = 0; i < marcos.length; i++) {
      try { marcos[i].contentWindow.postMessage({tipo: "venb-ruta", version: 1, pedir: "altura"}, "*"); } catch (err) { /* aún sin cargar */ }
    }
  }
  pedirAlturas();
  if (document.readyState !== "complete") window.addEventListener("load", pedirAlturas);
})();
