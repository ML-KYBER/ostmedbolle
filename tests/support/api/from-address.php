<?php
// PHP's own server only sees this machine, so the test says where the visitor comes from.
$_SERVER['REMOTE_ADDR'] = $_SERVER['HTTP_X_TEST_ADDRESS'] ?? $_SERVER['REMOTE_ADDR'];
require $_SERVER['DOCUMENT_ROOT'] . '/api/score.php';
return true;
