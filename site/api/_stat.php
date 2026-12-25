<?php
declare(strict_types=1);

const STAT_VERSION = 1;
const STAT_ANDET = 20;
const STAT_LOFT = 20000;
const STAT_GEMT = 400 * 86400;
const STAT_MAANEDER = 25;
const STAT_MINUTTER = 60;
const STAT_BLOK = 256;

const STAT_SIDER = ['forside', 'kort', 'indeks', 'wrapped'];

const STAT_BRUG = [
    'kort',
    'sang',
    'quiz',
    'disco',
    'spil-fang',
    'spil-slange',
    'spil-ost',
    'spil-vende',
    'spil-brud',
    'spil-flugt',
    'sol',
    'flere',
    'kiosk',
];

const STAT_ROBOT = '/bot[\/;).]|bot$|\+https?:|crawl|spider|slurp|archiv|headless|lighthouse|pagespeed|python|curl\/|wget|httpclient|okhttp|axios|go-http|java\/|scrapy|phantom|selenium|puppeteer|playwright|bytespider|ahrefs|semrush|yandex|baidu|petal|meta-externalagent|chatgpt-user|oai-searchbot|perplexity-user|claude-user|google-inspectiontool|googleother|uptime|pingdom|statuscake|monitor/';

const STAT_APPER = [
    'instagram' => 'instagram.com',
    'fban/' => 'facebook.com',
    'fbav/' => 'facebook.com',
    'fb_iab' => 'facebook.com',
    'fbios' => 'facebook.com',
    'musical_ly' => 'tiktok.com',
    'bytedancewebview' => 'tiktok.com',
    'tiktok' => 'tiktok.com',
    'linkedinapp' => 'linkedin.com',
    'gsa/' => 'google.com',
    'snapchat' => 'snapchat.com',
    'pinterest' => 'pinterest.com',
];

const STAT_KILDER = [
    'ai' => [
        'chatgpt.com',
        'chat.openai.com',
        'perplexity.ai',
        'gemini.google.com',
        'bard.google.com',
        'copilot.microsoft.com',
        'claude.ai',
        'meta.ai',
        'chat.mistral.ai',
        'grok.com',
        'you.com',
        'phind.com',
        'chat.deepseek.com',
    ],
    'instagram' => ['instagram.com', 'com.instagram.android'],
    'facebook' => [
        'facebook.com',
        'fb.com',
        'fb.me',
        'messenger.com',
        'com.facebook.katana',
        'com.facebook.orca',
        'com.facebook.lite',
    ],
    'tiktok' => ['tiktok.com', 'com.zhiliaoapp.musically', 'com.ss.android.ugc.trill'],
    'linkedin' => ['linkedin.com', 'lnkd.in', 'com.linkedin.android'],
    'youtube' => ['youtube.com', 'youtu.be', 'com.google.android.youtube'],
    'reddit' => ['reddit.com', 'redd.it', 'com.reddit.frontpage'],
    'ek' => ['ek.dk'],
    'google' => ['com.google.android.googlequicksearchbox'],
    'soeg' => [
        'bing.com',
        'duckduckgo.com',
        'ecosia.org',
        'startpage.com',
        'search.brave.com',
        'yahoo.com',
        'yandex.com',
        'yandex.ru',
        'qwant.com',
        'baidu.com',
        'kagi.com',
        'ask.com',
        'aol.com',
        'seznam.cz',
        'naver.com',
    ],
];

function stat_file(): string
{
    return (getenv('BMO_DATA') ?: dirname(__DIR__, 2) . '/data') . '/stat.sqlite';
}

function stat_now(): int
{
    return time() + (PHP_SAPI === 'cli-server' ? (int) getenv('BMO_FORSKYD') : 0);
}

function stat_header(array $server, string $name): string
{
    return strtolower(
        trim((string) ($server['HTTP_' . strtoupper(str_replace('-', '_', $name))] ?? '')),
    );
}

function stat_on(string $host, string $domain): bool
{
    return $host === $domain || str_ends_with($host, '.' . $domain);
}

function stat_host(string $host): string
{
    $host = strtolower(rtrim($host, '.'));
    if ($host === '') {
        return '';
    }
    if (preg_match('/^[a-z0-9][a-z0-9.-]{0,252}$/D', $host) !== 1) {
        return 'ukendt';
    }
    return (string) preg_replace('/^(?:www\d?|m|l|lm|mobile|out)\./', '', $host);
}

function stat_andet(string $host): string
{
    if (
        strlen($host) > 64 ||
        preg_match('/^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)+$/D', $host) !== 1 ||
        preg_match('/^[0-9.]+$/D', $host) === 1
    ) {
        return 'ukendt';
    }
    return $host;
}

function stat_kilde(string $host): string
{
    if ($host === '') {
        return 'direkte';
    }
    foreach (STAT_KILDER as $kilde => $domains) {
        foreach ($domains as $domain) {
            if (stat_on($host, $domain)) {
                return $kilde;
            }
        }
    }
    return preg_match('/(^|\.)google\.(com?\.)?[a-z]{2,3}$/D', $host) ? 'google' : 'andet';
}

function stat_ind(mixed $in): ?array
{
    if (
        !is_array($in) ||
        (array_is_list($in) && $in !== []) ||
        array_diff(array_keys($in), ['side', 'ny', 'fra', 'brug']) !== []
    ) {
        return null;
    }
    $side = $in['side'] ?? null;
    $ny = $in['ny'] ?? false;
    $fra = $in['fra'] ?? '';
    $brug = $in['brug'] ?? [];
    if (
        ($side !== null && !in_array($side, STAT_SIDER, true)) ||
        !is_bool($ny) ||
        !is_string($fra) ||
        strlen($fra) > 253 ||
        !is_array($brug) ||
        !array_is_list($brug) ||
        count($brug) > 20
    ) {
        return null;
    }
    foreach ($brug as $name) {
        if (!in_array($name, STAT_BRUG, true)) {
            return null;
        }
    }
    if ($side === null && $brug === []) {
        return null;
    }
    return ['side' => $side, 'ny' => $side !== null && $ny, 'fra' => $fra, 'brug' => $brug];
}

function stat_hvad(array $in, array $server): array
{
    if (stat_header($server, 'sec-gpc') === '1' || stat_header($server, 'dnt') === '1') {
        return [];
    }
    $ua = stat_header($server, 'user-agent');
    if ($ua === '' || !str_contains($ua, 'mozilla/') || preg_match(STAT_ROBOT, $ua)) {
        return [];
    }
    $out = [];
    foreach ($in['brug'] as $name) {
        $out[] = ['brug', $name];
    }
    $side = $in['side'];
    if ($side === null) {
        return $out;
    }
    $out[] = ['side', $side];
    if (!$in['ny']) {
        return $out;
    }
    $own = strtolower((string) preg_replace('/:\d+$/', '', (string) ($server['HTTP_HOST'] ?? '')));
    $host = stat_host($in['fra']);
    if ($host !== '' && $own !== '' && stat_on($host, $own)) {
        return $out;
    }
    if ($host === '') {
        foreach (STAT_APPER as $token => $app) {
            if (str_contains($ua, $token)) {
                $host = $app;
                break;
            }
        }
    }
    $kilde = stat_kilde($host);
    $mobile = stat_header($server, 'sec-ch-ua-mobile');
    $phone = $mobile === '?1' || ($mobile !== '?0' && str_contains($ua, 'mobi'));
    $out[] = ['besoeg', ''];
    $out[] = ['indgang', $side];
    $out[] = ['kilde', $kilde];
    $out[] = ['enhed', $phone ? 'telefon' : 'computer'];
    if ($kilde === 'andet') {
        $out[] = ['andet', stat_andet($host)];
    }
    return $out;
}

function stat_db(string $file): PDO
{
    $db = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $db->exec('PRAGMA busy_timeout = 50');
    $db->exec('PRAGMA secure_delete = ON');
    return $db;
}

function stat_seal(string $pk, int $t, array $counts): string
{
    $secret = random_bytes(SODIUM_CRYPTO_SCALARMULT_SCALARBYTES);
    $epk = sodium_crypto_scalarmult_base($secret);
    $shared = sodium_crypto_scalarmult($secret, $pk);
    sodium_memzero($secret);
    $key = hash_hkdf('sha256', $shared, 32, 'bmo-stat/v1', $epk . $pk);
    sodium_memzero($shared);
    $json = json_encode(
        ['v' => STAT_VERSION, 't' => $t, 'taeller' => $counts],
        JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE,
    );
    $json .= str_repeat(' ', STAT_BLOK - (strlen($json) % STAT_BLOK));
    $iv = random_bytes(12);
    $tag = '';
    $box = openssl_encrypt(
        $json,
        'aes-256-gcm',
        $key,
        OPENSSL_RAW_DATA,
        $iv,
        $tag,
        'bmo-stat/v1|' . $t,
        16,
    );
    sodium_memzero($key);
    if (!is_string($box)) {
        throw new RuntimeException('segl');
    }
    return chr(STAT_VERSION) . $epk . $iv . $box . $tag;
}

function stat_prune(PDO $db, int $hour, int $now): void
{
    $db->prepare('DELETE FROM time WHERE t < ?')->execute([$hour - STAT_GEMT]);
    $db->prepare('DELETE FROM minut WHERE m < ?')->execute([intdiv($now, 60) - STAT_MINUTTER]);
    $db->prepare('DELETE FROM dag WHERE dag < ?')->execute([
        date('Y-m-d', (int) strtotime('-' . STAT_MAANEDER . ' months', $now)),
    ]);
}

function stat_close(PDO $db, string $pk, int $hour): int
{
    $rows = $db->prepare('SELECT t, felt, vaerdi, n FROM taeller WHERE t < ? ORDER BY t');
    $rows->execute([$hour]);
    $hours = [];
    foreach ($rows->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $hours[(int) $row['t']][$row['felt']][$row['vaerdi']] = (int) $row['n'];
    }
    $insert = $db->prepare('INSERT INTO time (t, boks) VALUES (?, ?)');
    foreach ($hours as $t => $counts) {
        $insert->bindValue(1, $t, PDO::PARAM_INT);
        $insert->bindValue(2, stat_seal($pk, $t, $counts), PDO::PARAM_LOB);
        $insert->execute();
    }
    if ($hours !== []) {
        $db->prepare('DELETE FROM taeller WHERE t < ?')->execute([$hour]);
    }
    return count($hours);
}

function stat_key(PDO $db): ?string
{
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() !== STAT_VERSION) {
        return null;
    }
    $pk = $db->query('SELECT pk FROM noegle WHERE id = 1')->fetchColumn();
    return is_string($pk) && strlen($pk) === SODIUM_CRYPTO_SCALARMULT_BYTES ? $pk : null;
}

function stat_count(array $in, array $server): void
{
    $file = stat_file();
    if (!is_file($file)) {
        return;
    }
    $what = stat_hvad($in, $server);
    if ($what === []) {
        return;
    }
    $db = stat_db($file);
    $pk = stat_key($db);
    if ($pk === null) {
        return;
    }
    $now = stat_now();
    $hour = intdiv($now, 3600) * 3600;
    $db->exec('BEGIN IMMEDIATE');
    try {
        $views = $db->prepare(
            "SELECT COALESCE(SUM(n), 0) FROM taeller WHERE t = ? AND felt = 'side'",
        );
        $views->execute([$hour]);
        if ((int) $views->fetchColumn() < STAT_LOFT) {
            $add = $db->prepare(
                'INSERT INTO taeller (t, felt, vaerdi, n) VALUES (?, ?, ?, 1) ON CONFLICT (t, felt, vaerdi) DO UPDATE SET n = n + 1',
            );
            foreach ($what as [$felt, $vaerdi]) {
                if ($felt === 'andet') {
                    $known = $db->prepare(
                        "SELECT COUNT(*), SUM(vaerdi = ?) FROM taeller WHERE t = ? AND felt = 'andet'",
                    );
                    $known->execute([$vaerdi, $hour]);
                    [$all, $same] = $known->fetch(PDO::FETCH_NUM);
                    if ((int) $same === 0 && (int) $all >= STAT_ANDET) {
                        $vaerdi = 'flere';
                    }
                }
                $add->execute([$hour, $felt, $vaerdi]);
                if ($felt === 'side') {
                    $db->prepare(
                        'INSERT INTO minut (m, n) VALUES (?, 1) ON CONFLICT (m) DO UPDATE SET n = n + 1',
                    )->execute([intdiv($now, 60)]);
                }
            }
        }
        stat_prune($db, $hour, $now);
        $db->exec('COMMIT');
    } catch (Throwable $error) {
        $db->exec('ROLLBACK');
        throw $error;
    }
    $open = $db->prepare('SELECT 1 FROM taeller WHERE t < ? LIMIT 1');
    $open->execute([$hour]);
    if ($open->fetchColumn() === false) {
        return;
    }
    $db->exec('BEGIN IMMEDIATE');
    try {
        stat_close($db, $pk, $hour);
        $db->exec('COMMIT');
    } catch (Throwable) {
        $db->exec('ROLLBACK');
        error_log('bmo-stat: segl');
    }
}
