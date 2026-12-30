<?php
// VenB: lista de las rutas de esta carpeta (eventos y propuestas) para VenB móvil y la página de propuestas del blog.
// Cada subcarpeta es una ruta exportada con «Ruta para una web» (su ruta.json, index.html, GPX, PDF y, si lo trae, el
// vídeo en MP4). Para añadir una ruta basta con subir su carpeta aquí: este listado la encuentra solo.
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache');
header('Access-Control-Allow-Origin: *');
$base = __DIR__;
$out = array();
foreach (scandir($base) as $d) {
  if ($d === '' || $d[0] === '.' || !preg_match('/^[A-Za-z0-9._-]+$/', $d) || !is_dir("$base/$d")) continue;
  $f = "$base/$d/ruta.json";
  if (!is_file($f)) continue;
  $D = json_decode(file_get_contents($f), true);
  if (!is_array($D) || empty($D['nombre'])) continue;
  $h = isset($D['horario']) && is_array($D['horario']) ? $D['horario'] : array();
  // con fecha si la ruta marca la salida (4.12: también una ficha de club con «Salida» marcada; las fichas anteriores,
  // sin «horario», no la llevan)
  $con_salida = !empty($D['salida']) && ($h ? !(array_key_exists('salida', $h) && $h['salida'] === false) : empty($D['ficha']));
  $primero = function ($patron) use ($base, $d) { $g = glob("$base/$d/$patron"); return $g ? basename($g[0]) : null; };
  $out[] = array(
    'carpeta' => $d,
    'nombre' => (string)$D['nombre'],
    'subtitulo' => isset($D['subtitulo']) ? (string)$D['subtitulo'] : '',
    'km' => round((float)(isset($D['total_km']) ? $D['total_km'] : 0), 1),
    'desnivel' => round((float)(isset($D['total_asc']) ? $D['total_asc'] : 0)),
    'salida' => $con_salida ? (string)$D['salida'] : null,
    'promotor' => isset($D['promotor']['nombre']) ? (string)$D['promotor']['nombre'] : '',
    'web' => isset($D['promotor']['web']) && is_string($D['promotor']['web']) ? $D['promotor']['web'] : '',     // 4.34: enlace del logo
    // logo del promotor (data: URI dentro de ruta.json), para la fila de VenB móvil; los muy grandes, no
    'logo' => (isset($D['promotor']['logo']) && is_string($D['promotor']['logo']) && strpos($D['promotor']['logo'], 'data:image/') === 0
               && strlen($D['promotor']['logo']) < 200000) ? $D['promotor']['logo'] : null,
    'pagina' => is_file("$base/$d/index.html"),
    'video' => $primero('*.mp4'),
    'gpx' => $primero('*.gpx'),
    'pdf' => isset($D['infografia']) && $D['infografia'] && is_file("$base/$d/" . basename($D['infografia'])) ? basename($D['infografia']) : null,
    // ficha «versión club» (4.19)
    'ficha' => isset($D['ficha_club']) && $D['ficha_club'] && is_file("$base/$d/" . basename($D['ficha_club'])) ? basename($D['ficha_club']) : null,
    'modificada' => date('c', filemtime($f)),
  );
}
// los eventos (con fecha) por fecha; después, las rutas sin fecha por nombre
usort($out, function ($a, $b) {
  if (($a['salida'] === null) !== ($b['salida'] === null)) return $a['salida'] === null ? 1 : -1;
  if ($a['salida'] !== null && $a['salida'] !== $b['salida']) return strcmp($a['salida'], $b['salida']);
  return strcasecmp($a['nombre'], $b['nombre']);
});
echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
