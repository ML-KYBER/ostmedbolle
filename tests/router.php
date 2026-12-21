<?php
$root = $_SERVER['DOCUMENT_ROOT'];
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
if (str_ends_with($path, '.php')) return false;
if (preg_match('#^/jul(/.*)?$#', $path)) { header('Location: /taarnet/', true, 302); return true; }
$file = realpath($root . $path);
if ($file && is_dir($file)) $file = realpath($file . '/index.html');
if (!$file || !str_starts_with($file, realpath($root)) || !is_file($file)) { http_response_code(404); echo 'nf'; return true; }
$types = ['html'=>'text/html; charset=utf-8','js'=>'text/javascript','mjs'=>'text/javascript','css'=>'text/css','json'=>'application/json','svg'=>'image/svg+xml','png'=>'image/png','jpg'=>'image/jpeg','webp'=>'image/webp','woff2'=>'font/woff2','pbf'=>'application/x-protobuf','pmtiles'=>'application/octet-stream','webmanifest'=>'application/manifest+json','ico'=>'image/x-icon','mp4'=>'video/mp4','glb'=>'model/gltf-binary','mp3'=>'audio/mpeg'];
$ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
header('Content-Type: ' . ($types[$ext] ?? 'application/octet-stream'));
header('Accept-Ranges: bytes');
header('Cache-Control: no-store');
if (str_starts_with($path, '/kort/') && $ext === 'html') {
  header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; require-trusted-types-for 'script'; trusted-types kort decodeHTMLEntitiesPolicy 'allow-duplicates'");
}
$size = filesize($file);
if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d*)-(\d*)/', $_SERVER['HTTP_RANGE'], $m)) {
  $start = $m[1] === '' ? max(0, $size - (int)$m[2]) : (int)$m[1];
  $end = ($m[1] !== '' && $m[2] !== '') ? min((int)$m[2], $size - 1) : $size - 1;
  http_response_code(206);
  header("Content-Range: bytes $start-$end/$size");
  header('Content-Length: ' . ($end - $start + 1));
  $fh = fopen($file, 'rb'); fseek($fh, $start); echo fread($fh, $end - $start + 1); fclose($fh);
  return true;
}
header('Content-Length: ' . $size);
readfile($file);
return true;
