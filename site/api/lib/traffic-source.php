<?php
declare(strict_types=1);

/** An app that opens a link in its own browser says its name there, not in the referrer. */
const APP_HOSTS = [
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

const SOURCE_HOSTS = [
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

const UNKNOWN_HOST = 'ukendt';
const OTHER_SOURCE = 'andet';
const LONGEST_COUNTED_HOST = 64;

function plain_host(string $host): string
{
    $host = strtolower(rtrim($host, '.'));
    if ($host === '') {
        return '';
    }
    if (preg_match('/^[a-z0-9][a-z0-9.-]{0,252}$/D', $host) !== 1) {
        return UNKNOWN_HOST;
    }
    return (string) preg_replace('/^(?:www\d?|m|l|lm|mobile|out)\./', '', $host);
}

function is_host_of(string $host, string $domain): bool
{
    return $host === $domain || str_ends_with($host, '.' . $domain);
}

function app_host(string $browser): string
{
    foreach (APP_HOSTS as $token => $host) {
        if (str_contains($browser, $token)) {
            return $host;
        }
    }
    return '';
}

function traffic_source(string $host): string
{
    if ($host === '') {
        return 'direkte';
    }
    foreach (SOURCE_HOSTS as $source => $domains) {
        if (array_any($domains, fn(string $domain): bool => is_host_of($host, $domain))) {
            return $source;
        }
    }
    return preg_match('/(^|\.)google\.(com?\.)?[a-z]{2,3}$/D', $host) ? 'google' : OTHER_SOURCE;
}

function counted_host(string $host): string
{
    $counted =
        strlen($host) <= LONGEST_COUNTED_HOST &&
        preg_match('/^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)+$/D', $host) === 1 &&
        preg_match('/^[0-9.]+$/D', $host) !== 1;
    return $counted ? $host : UNKNOWN_HOST;
}
