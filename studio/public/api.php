<?php
declare(strict_types=1);
$app = dirname(__DIR__) . '/studio-app';
require (is_dir($app) ? $app : dirname(__DIR__) . '/app') . '/start.php';
