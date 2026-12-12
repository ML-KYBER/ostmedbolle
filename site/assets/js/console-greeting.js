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
    '%c/           forsiden\n/kort       Bollekortet\n/indeks     Bolleindekset\n/regnskab   Bolleregnskabet\n/llms.txt   hele siden som tekst',
    'font:12px/1.6 monospace;color:#6B5A4C',
  );
  console.log(
    '%cEasteregg: tast tre bogstaver, du kender dem. Mobil: tryk 10 gange på logoet.\nScores tjekkes på serveren. Snyd med måde.',
    'font:13px/1.6 system-ui,sans-serif;color:#6B5A4C',
  );
}
