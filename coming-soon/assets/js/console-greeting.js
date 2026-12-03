export function setupConsoleGreeting() {
  console.log(
    '%c' +
      String.raw`
 ____   __  __    ___
| __ ) |  \/  |  / _ \
|  _ \ | |\/| | | | | |
| |_) || |  | | | |_| |
|____/ |_|  |_|  \___/
`,
    'color:#FF632C;font:700 14px/1.15 monospace',
  );
  console.log('%cHej udvikler.', 'font:700 18px system-ui,sans-serif;color:#2B1D14');
  console.log(
    '%cDu har fundet bagdøren til bageriet. Skriv det hemmelige ord på siden for en overraskelse: tre bogstaver, du kender dem allerede.\nPå mobilen: tryk ti gange hurtigt på logoet.\nOg highscoren? Serveren tjekker hver eneste score, så snyd med måde.',
    'font:13px/1.6 system-ui,sans-serif;color:#6B5A4C',
  );
}
