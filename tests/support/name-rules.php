<?php
declare(strict_types=1);

require __DIR__ . '/../../site/api/_navne.php';

$vectors = json_decode((string) file_get_contents(__DIR__ . '/../fixtures/name-rules.json'), true);
$ok = 0;
$fail = 0;
foreach ($vectors['fold'] as [$input, $expected]) {
    if (name_fold($input) === $expected) {
        $ok++;
    } else {
        $fail++;
        echo 'FAIL php fold ' . json_encode($input, JSON_UNESCAPED_UNICODE) . ' -> ' . name_fold($input) . ', want ' . $expected . "\n";
    }
}
foreach ($vectors['valid'] as [$input, $expected]) {
    $got = name_clean($input) !== null;
    if ($got === $expected) {
        $ok++;
    } else {
        $fail++;
        echo 'FAIL php valid ' . json_encode($input, JSON_UNESCAPED_UNICODE) . ' got ' . json_encode($got) . ', want ' . json_encode($expected) . "\n";
    }
}
echo "ok $ok, fail $fail\n";
exit($fail ? 1 : 0);
