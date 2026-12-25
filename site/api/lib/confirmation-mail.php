<?php
declare(strict_types=1);

const SITE_URL = 'https://ostmedbolle.dk';
const SENDER = 'kontakt@ostmedbolle.dk';
const CONFIRMATION_SUBJECT = 'Du står på listen. Nyhedsbrevet er i ovnen.';

const CONFIRMATION = [
    'thanks' =>
        'Tak, fordi du skrev dig op. Du står nu på listen til nyhedsbrevet fra ostmedbolle.dk.',
    'honestly' =>
        'nyhedsbrevet er ikke koblet til endnu. Det er en funktion, der kommer snart, så indtil videre er det her den eneste mail, du får fra os.',
    'later' =>
        'Når det går i gang, sender vi nyt om anmeldelser, nye steder på Bollekortet og vinderen af Folkets næste bolle. Højst én mail om måneden.',
    'regret' => 'Var det ikke dig, eller har du fortrudt?',
    'stored' =>
        'Vi gemmer kun dit fornavn, din mailadresse, tidspunktet og den tekst, du sagde ja til.',
    'sender' =>
        'Ostmedbolle.dk er en legeplads inspireret af et skoleprojekt om Bolle med Ost. Det er os, ikke Bolle med Ost, der sender denne mail.',
];

/** @param string $code what makes the link in this mail able to delete the address */
function confirmation_text(string $code): string
{
    $say = CONFIRMATION;
    $paragraphs = [
        'Hej',
        $say['thanks'],
        "Helt ærligt: {$say['honestly']}",
        $say['later'],
        "{$say['regret']} Afmeld her, så sletter vi dit navn og din mailadresse med det samme:\r\n" .
        leave_link($code),
        "{$say['stored']} Læs mere i privatlivspolitikken:\r\n" . SITE_URL . '/#privatliv',
        "Hilsen holdet bag ostmedbolle.dk\r\n" . SENDER,
        $say['sender'],
    ];
    return implode("\r\n\r\n", $paragraphs) . "\r\n";
}

function confirmation_html(string $code): string
{
    $say = CONFIRMATION;
    $link = fn(
        string $address,
        string $text,
    ): string => "<a href=\"$address\" style=\"color:#2b1d14;text-decoration:underline;\">$text</a>";
    $large = '<p style="margin:0 0 16px;font-size:16px;line-height:1.5;">';
    $small = '<p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#6b5a4c;">';
    $leave = $link(leave_link($code), 'Afmeld her');
    $privacy = $link(SITE_URL . '/#privatliv', 'Læs privatlivspolitikken');
    $write = $link('mailto:' . SENDER, SENDER);
    return implode('', [
        '<!doctype html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
        '<title>' . CONFIRMATION_SUBJECT . '</title></head>',
        '<body style="margin:0;padding:24px 12px;background:#f9f3e8;color:#2b1d14;font-family:Arial,Helvetica,sans-serif;">',
        '<div style="max-width:460px;margin:0 auto;padding:28px 24px 20px;background:#fff9ee;border:2px solid #2b1d14;border-radius:20px;">',
        '<p style="margin:0 0 16px;font-size:28px;line-height:1.15;font-weight:bold;color:#e0501d;">Du står på listen</p>',
        "$large{$say['thanks']}</p>",
        "$large<strong>Helt ærligt:</strong> {$say['honestly']}</p>",
        "$large{$say['later']}</p>",
        "$large{$say['regret']} $leave, så sletter vi dit navn og din mailadresse med det samme.</p>",
        "$small{$say['stored']} $privacy.</p>",
        "{$small}Hilsen holdet bag ostmedbolle.dk<br>$write</p>",
        "<p style=\"margin:0;font-size:13px;line-height:1.5;color:#6b5a4c;\">{$say['sender']}</p>",
        '</div></body></html>',
    ]);
}

function leave_link(string $code): string
{
    return SITE_URL . "/#afmeld=$code";
}
