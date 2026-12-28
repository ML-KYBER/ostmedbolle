<?php
declare(strict_types=1);

require_once __DIR__ . '/confirmation-mail.php';

const HOME_LINK = '<p><a class="btn alt" href="/">Til forsiden</a></p>';

/** The address of the form carries the token, so nothing here needs a script. */
function question_page(string $token): string
{
    return confirmation_page('Vil du have nyhedsbrevet?', [
        '<p>Tryk på knappen, så står du på listen til nyhedsbrevet fra ostmedbolle.dk.</p>',
        '<form method="post" action="' . confirm_path($token) . '">',
        '<button class="btn" type="submit">Ja, skriv mig op</button></form>',
        '<p class="lille">Var det ikke dig, der skrev adressen, så luk bare siden. Uden dit tryk kommer du ikke på listen.</p>',
        '<p class="lille"><a href="/#privatliv">Sådan passer vi på din mailadresse</a></p>',
    ]);
}

function confirmed_page(string $code): string
{
    return confirmation_page('Du står på listen', [
        '<p>Tak. Nyhedsbrevet er stadig i ovnen. Du får det, når det er klar.</p>',
        '<p>Fortryder du, kan du ' .
        leave_anchor($code) .
        '. Det kan du også altid gøre med linket i mailen.</p>',
        HOME_LINK,
    ]);
}

function used_link_page(string $code): string
{
    return confirmation_page('Linket er brugt', [
        '<p>Du har allerede bekræftet og står på listen, så du skal ikke gøre mere.</p>',
        '<p>Vil du af listen igen, kan du ' . leave_anchor($code) . '.</p>',
        HOME_LINK,
    ]);
}

function old_link_page(): string
{
    return confirmation_page('Linket virker ikke længere', [
        '<p>Det gælder i 48 timer og kan kun bruges én gang. Har du fået flere mails fra os, så brug linket i den nyeste.</p>',
        '<p>Vil du have nyhedsbrevet, så skriv dig op igen på forsiden.</p>',
        HOME_LINK,
    ]);
}

function failure_page(): string
{
    return confirmation_page('Det gik ikke', ['<p>Prøv igen om lidt.</p>', HOME_LINK]);
}

function leave_anchor(string $code): string
{
    return "<a href=\"/#afmeld=$code\">afmelde dig her</a>";
}

/** @param list<string> $parts markup of our own */
function confirmation_page(string $heading, array $parts): string
{
    return implode("\n", [
        '<!doctype html>',
        '<html lang="da">',
        '<head>',
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
        '<title>' . rtrim($heading, '?') . ': Bolle med Ost</title>',
        '<meta name="robots" content="noindex">',
        '<meta name="color-scheme" content="light dark">',
        '<meta name="theme-color" content="#F9F3E8" media="(prefers-color-scheme: light)">',
        '<meta name="theme-color" content="#141B2F" media="(prefers-color-scheme: dark)">',
        '<link rel="stylesheet" href="/assets/css/pages/confirm-signup.css">',
        '<link rel="icon" type="image/png" href="/assets/favicon.png">',
        '</head>',
        '<body>',
        '<main>',
        '<img src="/assets/bun-1.svg" alt="" width="200" height="142">',
        "<h1>$heading</h1>",
        ...$parts,
        '</main>',
        '</body>',
        '</html>',
        '',
    ]);
}
