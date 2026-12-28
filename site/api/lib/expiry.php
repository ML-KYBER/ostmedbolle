<?php
declare(strict_types=1);

require_once __DIR__ . '/clock.php';
require_once __DIR__ . '/storage.php';

const EXPIRY_PAUSE_SECONDS = 300;

/**
 * One line for each file that holds something with a lifetime. A file nobody has needed yet is
 * left alone.
 *
 * @return array<string, callable(int): void> file => what deletes the rows whose time is up
 */
function expiry_steps(): array
{
    require_once __DIR__ . '/ratings.php';
    require_once __DIR__ . '/votes.php';
    require_once __DIR__ . '/consent.php';
    require_once __DIR__ . '/statistics.php';
    require_once __DIR__ . '/score-list.php';
    require_once __DIR__ . '/newsletter.php';
    return [
        'bedom.sqlite' => expire_ratings(...),
        'stem.sqlite' => expire_votes(...),
        'samtykke.sqlite' => expire_consents(...),
        'stat.sqlite' => expire_statistics(...),
        'nyhed.sqlite' => expire_signups(...),
        'scores.json' => expire_scores(...),
    ];
}

/** Runs after the answer to a request of any kind, so nothing waits for its own next visitor. */
function delete_expired(): void
{
    try {
        $now = clock();
        if (!expiry_is_due($now)) {
            return;
        }
        foreach (expiry_steps() as $file => $expire) {
            if (is_file(data_folder() . "/$file")) {
                expire_file($expire, $now);
            }
        }
    } catch (Throwable $error) {
        log_failure($error);
    }
}

/** @param callable(int): void $expire */
function expire_file(callable $expire, int $now): void
{
    try {
        $expire($now);
    } catch (Throwable $error) {
        log_failure($error);
    }
}

function expiry_is_due(int $now): bool
{
    $file = open_file(data_folder() . '/expiry.last', 'c+');
    $isDue =
        flock($file, LOCK_EX | LOCK_NB) &&
        abs($now - (int) stream_get_contents($file)) >= EXPIRY_PAUSE_SECONDS;
    if ($isDue) {
        ftruncate($file, 0);
        rewind($file);
        fwrite($file, (string) $now);
    }
    fclose($file);
    return $isDue;
}
