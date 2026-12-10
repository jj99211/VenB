<?php
// VenB móvil: contador anónimo de instalaciones y aperturas de la aplicación, por mes (4.10).
//   POST/GET contador.php?e=instalacion|apertura  suma uno en el mes actual (sin IP, sin cookies, sin nada del móvil)
//   GET contador.php?ver=1                          cifras del mes, del año y totales (para la página de descargas)
// Los datos se guardan fuera de la web si el alojamiento lo permite; si no, en datos/, que .htaccess no deja leer.
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');
$candidatas = array();
if (!empty($_SERVER['DOCUMENT_ROOT'])) $candidatas[] = dirname($_SERVER['DOCUMENT_ROOT']) . '/venb-privado';
$candidatas[] = __DIR__ . '/datos';
$dir = null;
foreach ($candidatas as $c) {
  if (@is_dir($c) || @mkdir($c, 0750, true)) { if (@is_writable($c)) { $dir = $c; break; } }
}
if ($dir === null) { http_response_code(500); exit; }
$fichero = $dir . '/contador_venb_movil.json';
$tipos = array('instalacion', 'apertura');

if (isset($_GET['ver'])) {
  header('Content-Type: application/json; charset=utf-8');
  $d = @json_decode(@file_get_contents($fichero), true);
  if (!is_array($d)) $d = array();
  $mes = date('Y-m'); $anio = date('Y');
  $out = array('mes' => $mes);
  foreach ($tipos as $t) {
    $m = isset($d[$t]) && is_array($d[$t]) ? $d[$t] : array();
    $a = 0; $total = 0;
    foreach ($m as $k => $n) { $total += (int)$n; if (substr($k, 0, 4) === $anio) $a += (int)$n; }
    $out[$t] = array('mes' => isset($m[$mes]) ? (int)$m[$mes] : 0, 'anio' => $a, 'total' => $total);
  }
  echo json_encode($out);
  exit;
}

$e = isset($_GET['e']) ? $_GET['e'] : '';
if (!in_array($e, $tipos, true)) { http_response_code(400); exit; }
$f = @fopen($fichero, 'c+');
if ($f && flock($f, LOCK_EX)) {
  $d = json_decode(stream_get_contents($f), true);
  if (!is_array($d)) $d = array();
  $mes = date('Y-m');
  if (!isset($d[$e]) || !is_array($d[$e])) $d[$e] = array();
  $d[$e][$mes] = (isset($d[$e][$mes]) ? (int)$d[$e][$mes] : 0) + 1;
  ftruncate($f, 0); rewind($f);
  fwrite($f, json_encode($d));
  fflush($f); flock($f, LOCK_UN);
}
if ($f) fclose($f);
http_response_code(204);
