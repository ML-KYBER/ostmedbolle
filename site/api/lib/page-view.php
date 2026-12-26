<?php
declare(strict_types=1);

require_once __DIR__ . '/http.php';
require_once __DIR__ . '/traffic-source.php';

const COUNTED_PAGES = ['forside', 'kort', 'indeks', 'wrapped'];

const COUNTED_FEATURES = [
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

const FEATURES_AT_ONCE = 20;
const LONGEST_HOST = 253;

const ROBOTS =
    '/bot[\/;).]|bot$|\+https?:|crawl|spider|slurp|archiv|headless|lighthouse|pagespeed|' .
    'python|curl\/|wget|httpclient|okhttp|axios|go-http|java\/|scrapy|' .
    'phantom|selenium|puppeteer|playwright|' .
    'bytespider|ahrefs|semrush|yandex|baidu|petal|meta-externalagent|' .
    'chatgpt-user|oai-searchbot|perplexity-user|claude-user|google-inspectiontool|googleother|' .
    'uptime|pingdom|statuscake|monitor/';

/**
 * @param array<mixed> $request
 * @return PageView|null null when no page of the site would send this
 */
function page_view(array $request): ?array
{
    $page = $request['side'] ?? null;
    $new = $request['ny'] ?? false;
    $from = $request['fra'] ?? '';
    $features = $request['brug'] ?? [];
    if (
        array_diff(array_keys($request), ['side', 'ny', 'fra', 'brug']) ||
        ($page !== null && !in_array($page, COUNTED_PAGES, true)) ||
        !is_bool($new) ||
        !is_string($from) ||
        strlen($from) > LONGEST_HOST ||
        !are_features($features) ||
        ($page === null && $features === [])
    ) {
        return null;
    }
    return [
        'page' => $page,
        'new' => $page !== null && $new,
        'from' => $from,
        'features' => $features,
    ];
}

/** @phpstan-assert-if-true list<string> $features */
function are_features(mixed $features): bool
{
    return is_array($features) &&
        array_is_list($features) &&
        count($features) <= FEATURES_AT_ONCE &&
        array_all($features, fn(mixed $name): bool => in_array($name, COUNTED_FEATURES, true));
}

/**
 * @param PageView $view
 * @return list<array{string, string}> field and value
 */
function view_counters(array $view): array
{
    if (!is_counted_visitor()) {
        return [];
    }
    $counters = array_map(fn(string $name): array => ['brug', $name], $view['features']);
    if ($view['page'] === null) {
        return $counters;
    }
    $counters[] = ['side', $view['page']];
    $host = plain_host($view['from']);
    if (!$view['new'] || is_own_host($host)) {
        return $counters;
    }
    $host = $host === '' ? app_host(request_header('user-agent')) : $host;
    $source = traffic_source($host);
    $counters[] = ['besoeg', ''];
    $counters[] = ['indgang', $view['page']];
    $counters[] = ['kilde', $source];
    $counters[] = ['enhed', is_phone() ? 'telefon' : 'computer'];
    if ($source === OTHER_SOURCE) {
        $counters[] = [OTHER_SOURCE, counted_host($host)];
    }
    return $counters;
}

function is_counted_visitor(): bool
{
    $browser = request_header('user-agent');
    return request_header('sec-gpc') !== '1' &&
        request_header('dnt') !== '1' &&
        str_contains($browser, 'mozilla/') &&
        !preg_match(ROBOTS, $browser);
}

function is_own_host(string $host): bool
{
    $own = (string) preg_replace('/:\d+$/', '', strtolower(server_value('HTTP_HOST')));
    return $host !== '' && $own !== '' && is_host_of($host, $own);
}

function is_phone(): bool
{
    return match (request_header('sec-ch-ua-mobile')) {
        '?1' => true,
        '?0' => false,
        default => str_contains(request_header('user-agent'), 'mobi'),
    };
}

function request_header(string $name): string
{
    return strtolower(trim(server_value('HTTP_' . strtoupper(str_replace('-', '_', $name)))));
}
