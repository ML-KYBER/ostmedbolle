<?php
declare(strict_types=1);

// Swear words and slurs in Danish and English, spelled out here so that none of them gets on a highscore list.
const BLOCKED_NAMES = [
    'fuk',
    'fck',
    'fuc',
    'sex',
    'sexy',
    'ass',
    'naz',
    'nazi',
    'nazis',
    'kkk',
    'fag',
    'dik',
    'cum',
    'pik',
    'lud',
    'hor',
    'hore',
    'røv',
    'kuk',
    'nig',
    'ngr',
    'tit',
    'tits',
    'xxx',
    'anal',
    'anus',
    'cock',
    'dick',
    'piss',
    'pis',
    'slut',
    'twat',
    'rape',
    'lort',
    'bøsse',
    'mongol',
    'idiot',
    'bmo',
    'bolle',
    'ost',
    'admin',
    'bolle med ost',
    'ost med bolle',
];
const BLOCKED_PARTS = [
    'fuck',
    'shit',
    'bitch',
    'cunt',
    'whore',
    'nigg',
    'neger',
    'faggot',
    'retard',
    'penis',
    'pussy',
    'dildo',
    'porn',
    'fisse',
    'kusse',
    'luder',
    'kneppe',
    'pikhoved',
    'perker',
    'spasser',
    'kælling',
    'hitler',
    'pædofil',
    'voldtægt',
    'jødesvin',
];

function name_fold(string $name): string
{
    static $folds = [];
    if (isset($folds[$name])) {
        return $folds[$name];
    }
    $plain = mb_strtolower(same_letters($name) ?? '', 'UTF-8');
    $fold = strtr(str_replace([' ', '-'], '', $plain), [
        '0' => 'o',
        '1' => 'l',
        'i' => 'l',
        '5' => 's',
    ]);
    if (count($folds) > 20000) {
        $folds = [];
    }
    return $folds[$name] = $fold;
}

function name_clean(mixed $name): ?string
{
    $name = is_string($name) ? same_letters($name) : null;
    if ($name === null) {
        return null;
    }
    $length = mb_strlen($name, 'UTF-8');
    $words = '/^[a-zæøåäöüé0-9]+(?:[ -][a-zæøåäöüé0-9]+)?$/iuD';
    return $length >= 3 && $length <= 12 && preg_match($words, $name) ? $name : null;
}

function same_letters(string $text): ?string
{
    if (!class_exists('Normalizer')) {
        return $text;
    }
    $normal = Normalizer::normalize($text, Normalizer::FORM_KC);
    return is_string($normal) ? $normal : null;
}

function name_blocked(string $name): bool
{
    static $names = null;
    static $parts = null;
    $names ??= array_map(name_fold(...), BLOCKED_NAMES);
    $parts ??= array_map(name_fold(...), BLOCKED_PARTS);
    $fold = name_fold($name);
    return in_array($fold, $names, true) ||
        array_any($parts, fn(string $part): bool => str_contains($fold, $part));
}
