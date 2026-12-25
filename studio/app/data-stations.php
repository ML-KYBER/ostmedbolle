<?php
declare(strict_types=1);

const STATION_REACH = 1200;

function metres_between(float $lat, float $lon, float $otherLat, float $otherLon): float
{
    return hypot(
        ($lat - $otherLat) * 111320,
        ($lon - $otherLon) * 111320 * cos(deg2rad(($lat + $otherLat) / 2)),
    );
}

/** @return array<int, Row> */
function station_list(): array
{
    static $list = null;
    if ($list === null) {
        $json = @file_get_contents(app_dir() . '/stations.json');
        $list = $json === false ? null : json_decode($json, true, 8);
        if (!is_array($list)) {
            throw new RuntimeException('stationer');
        }
    }
    return $list;
}

/** @return array{int, int}|null the number of the nearest station and the metres to it */
function place_station(float $lat, float $lon): ?array
{
    $best = null;
    foreach (station_list() as $index => $station) {
        foreach (
            $station['punkter'] ?? [[$station['lat'], $station['lon']]]
            as [$pointLat, $pointLon]
        ) {
            $metres = metres_between($lat, $lon, $pointLat, $pointLon);
            if ($best === null || $metres < $best[1]) {
                $best = [$index, $metres];
            }
        }
    }
    return $best !== null && $best[1] <= STATION_REACH ? [$best[0], (int) round($best[1])] : null;
}
