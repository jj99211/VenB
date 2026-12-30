<?php
// VenB: entrega a VenB móvil (la aplicación para el móvil, en vivirenbici.es) los datos de la ruta de esta carpeta, con
// permiso para leerlos desde otra web (CORS). Solo lee ruta.json: no recibe parámetros, no escribe nada ni da acceso a
// otros ficheros. Sustituye al .htaccess de versiones anteriores, que muchos alojamientos no aplican.
// VenB © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
header('Access-Control-Allow-Origin: *');
header('Cache-Control: no-cache');
$f = __DIR__ . '/ruta.json';
if (!is_file($f) || !is_readable($f)) { http_response_code(404); exit; }
header('Content-Type: application/json; charset=utf-8');
readfile($f);
