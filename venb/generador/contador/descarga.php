<?php
// VenB: contador anónimo de descargas de VenB y VenB Rutas desde la página de descargas del blog.
//   GET descarga.php?f=venb|rutas  suma uno en el mes actual y redirige al ZIP de la última versión en GitHub
//                                  (sin IP, sin cookies; no cuenta los robots ni las peticiones HEAD)
//   GET descarga.php?ver=1         cifras del mes, del año y totales de este contador (desde el 15/12/2026). El total
//                                  histórico lo suma la página con la API de GitHub.
// Los datos, junto a los de contador.php: fuera de la web si el alojamiento lo permite; si no, en datos/.
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');
$zips = array(
  'venb'  => 'https://github.com/jj99211/VenB/releases/latest/download/VenB.zip',
  'rutas' => 'https://github.com/jj99211/VenB/releases/latest/download/VenB-Rutas.zip',
);
$candidatas = array();
if (!empty($_SERVER['DOCUMENT_ROOT'])) $candidatas[] = dirname($_SERVER['DOCUMENT_ROOT']) . '/venb-privado';
$candidatas[] = __DIR__ . '/datos';
$dir = null;
foreach ($candidatas as $c) {
  if (@is_dir($c) || @mkdir($c, 0750, true)) { if (@is_writable($c)) { $dir = $c; break; } }
}
$fichero = $dir === null ? null : $dir . '/contador_venb_descargas.json';

if (isset($_GET['ver'])) {
  header('Content-Type: application/json; charset=utf-8');
  $d = $fichero ? @json_decode(@file_get_contents($fichero), true) : null;
  if (!is_array($d)) $d = array();
  $mes = date('Y-m'); $anio = date('Y');
  $out = array('mes' => $mes, 'desde' => '2026-12-15');
  foreach (array_keys($zips) as $t) {
    $m = isset($d[$t]) && is_array($d[$t]) ? $d[$t] : array();
    $a = 0; $total = 0;
    foreach ($m as $k => $n) { $total += (int)$n; if (substr($k, 0, 4) === $anio) $a += (int)$n; }
    $out[$t] = array('mes' => isset($m[$mes]) ? (int)$m[$mes] : 0, 'anio' => $a, 'total' => $total);
  }
  echo json_encode($out);
  exit;
}

$f = isset($_GET['f']) ? $_GET['f'] : '';
if (!isset($zips[$f])) { http_response_code(404); exit; }
$ua = isset($_SERVER['HTTP_USER_AGENT']) ? $_SERVER['HTTP_USER_AGENT'] : '';
$robot = $ua === '' || preg_match('/bot|crawl|spider|slurp|preview|fetch|monitor|curl|wget|python|httpclient|facebookexternalhit|whatsapp/i', $ua);
if ($fichero && !$robot && $_SERVER['REQUEST_METHOD'] === 'GET') {
  $h = @fopen($fichero, 'c+');
  if ($h && flock($h, LOCK_EX)) {
    $d = json_decode(stream_get_contents($h), true);
    if (!is_array($d)) $d = array();
    $mes = date('Y-m');
    if (!isset($d[$f]) || !is_array($d[$f])) $d[$f] = array();
    $d[$f][$mes] = (isset($d[$f][$mes]) ? (int)$d[$f][$mes] : 0) + 1;
    ftruncate($h, 0); rewind($h);
    fwrite($h, json_encode($d));
    fflush($h); flock($h, LOCK_UN);
  }
  if ($h) fclose($h);
}
header('Location: ' . $zips[$f], true, 302);
