<?php
declare(strict_types=1);

const SITE_URL = 'https://ostmedbolle.dk';
const SENDER = 'kontakt@ostmedbolle.dk';
const CONFIRMATION_SUBJECT = 'Bekræft din tilmelding til nyhedsbrevet';

const CONFIRMATION = [
    'why' =>
        'Den her mailadresse er skrevet op til nyhedsbrevet på ostmedbolle.dk. Var det dig, så åbn linket, og tryk på knappen på siden:',
    'nothing' =>
        'Linket virker i 48 timer. Gør du ingenting, kommer du ikke på listen, og vi sletter din adresse igen.',
    'sender' =>
        'Ostmedbolle.dk er en legeplads inspireret af et skoleprojekt om Bolle med Ost. Det er os, ikke Bolle med Ost, der sender denne mail.',
];

/** @param string $token what makes the link in this mail able to confirm the address */
function confirmation_text(string $token): string
{
    $say = CONFIRMATION;
    $paragraphs = [
        'Hej',
        "{$say['why']}\r\n" . SITE_URL . confirm_path($token),
        $say['nothing'],
        "Hilsen holdet bag ostmedbolle.dk\r\n" . SENDER,
        $say['sender'],
    ];
    return implode("\r\n\r\n", $paragraphs) . "\r\n";
}

function confirmation_html(string $token): string
{
    $say = CONFIRMATION;
    $link = SITE_URL . confirm_path($token);
    $large = '<p style="margin:0 0 16px;font-size:16px;line-height:1.5;">';
    $small = 'font-size:13px;line-height:1.5;color:#6b5a4c;">';
    $button =
        'display:inline-block;padding:12px 22px;background:#ff632c;color:#2b1d14;font-weight:bold;text-decoration:none;border:2px solid #2b1d14;border-radius:999px;';
    $write = '<a href="mailto:' . SENDER . '" style="color:#2b1d14;">' . SENDER . '</a>';
    return implode('', [
        '<!doctype html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
        '<title>' . CONFIRMATION_SUBJECT . '</title></head>',
        '<body style="margin:0;padding:24px 12px;background:#f9f3e8;color:#2b1d14;font-family:Arial,Helvetica,sans-serif;">',
        '<div style="max-width:460px;margin:0 auto;padding:28px 24px 20px;background:#fff9ee;border:2px solid #2b1d14;border-radius:20px;">',
        '<p style="margin:0 0 16px;font-size:28px;line-height:1.15;font-weight:bold;color:#e0501d;">Bekræft din tilmelding</p>',
        "$large{$say['why']}</p>",
        "$large<a href=\"$link\" style=\"$button\">Bekræft tilmeldingen</a></p>",
        "$large{$say['nothing']}</p>",
        "<p style=\"margin:0 0 12px;{$small}Hilsen holdet bag ostmedbolle.dk<br>$write</p>",
        "<p style=\"margin:0;$small{$say['sender']}</p>",
        '</div></body></html>',
    ]);
}

function confirm_path(string $token): string
{
    return "/api/nyhedsbrev.php?bekraeft=$token";
}
