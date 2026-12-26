import { h, icon } from '../core/dom.js';
import { backToMore } from '../core/list-page.js';
import { get, shortFailure } from '../core/api-client.js';
import { date, number } from '../core/format.js';
import { formatCsv } from '../core/csv-format.js';
import { saveFile } from '../core/download-file.js';
import { statsCsv } from '../stats/stats-data.js';

const SAFE_NAME = /^[\w.-]{1,80}$/;

function exportCard({ title, text, label, run }) {
  const status = h('p.eksport-tekst', { role: 'status', hidden: true });
  const message = h('p.besked', { role: 'alert', hidden: true });
  const button = h(
    'button.btn.fuld',
    {
      type: 'button',
      onclick: async () => {
        button.disabled = true;
        message.hidden = true;
        status.hidden = true;
        try {
          status.textContent = await run();
          status.hidden = false;
        } catch (error) {
          message.textContent =
            error.shown ?? shortFailure(error, 'Filen kunne ikke hentes. Prøv igen.');
          message.hidden = false;
        } finally {
          button.disabled = false;
        }
      },
    },
    icon('hent'),
    label,
  );
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', title)),
    h('div.stak', h('p.eksport-tekst', text), h('div.stak', button, status, message)),
  );
}

async function downloadCsv() {
  const { navn, indhold } = await get('eksport', { format: 'csv' });
  const { text, rows } = formatCsv(indhold);
  const name = SAFE_NAME.test(navn) ? navn : 'bmo-anmeldelser.csv';
  saveFile(name, new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const places = new Set(rows.slice(1).map(row => `${row[0]}|${row[1]}`)).size;
  return `Hentet: ${number(Math.max(0, rows.length - 1))} anmeldelser fra ${number(places)} steder.`;
}

function countReviews(leaves) {
  return leaves.reduce((sum, leaf) => {
    try {
      return sum + (JSON.parse(leaf).besog?.length ?? 0);
    } catch {
      return sum;
    }
  }, 0);
}

async function downloadSigned() {
  const { fil } = await get('udgivet');
  if (typeof fil !== 'string') {
    throw Object.assign(new Error('tom'), { shown: 'Der er ikke udgivet noget endnu.' });
  }
  let file;
  try {
    file = JSON.parse(fil);
  } catch {
    file = null;
  }
  const nr = Number.isInteger(file?.nr) ? file.nr : null;
  saveFile(
    nr === null ? 'bmo-udgivet.json' : `bmo-udgivet-${nr}.json`,
    new Blob([fil], { type: 'application/json' }),
  );
  const leaves = Array.isArray(file?.blade) ? file.blade : [];
  const signed = typeof file?.tid === 'string' ? `, underskrevet ${date(file.tid)}` : '';
  return `Hentet: udgivelse ${nr === null ? '' : `${nr} `}med ${number(countReviews(leaves))} anmeldelser fra ${number(leaves.length)} steder${signed}.`;
}

async function downloadStats() {
  const { text, days, first } = await statsCsv();
  saveFile(
    `bmo-statistik-${new Date().toISOString().slice(0, 10)}.csv`,
    new Blob([text], { type: 'text/csv;charset=utf-8' }),
  );
  if (days === 0) return 'Hentet. Der er ingen tal endnu.';
  return `Hentet: ${number(days)} ${days === 1 ? 'dag' : 'dage'} fra ${date(first)}.`;
}

export function mount(root) {
  root.append(
    backToMore(),
    h('h1', 'Eksport'),
    h(
      'p.eksport-tekst',
      'Hent alle anmeldelser til dit regneark eller den underskrevne fil, som kortet bygger på.',
    ),
    h(
      'div.eksport-liste',
      exportCard({
        title: 'Regneark',
        text: 'Alle anmeldelser, også de skjulte, som en CSV-fil til Excel eller Numbers.',
        label: 'Hent CSV',
        run: downloadCsv,
      }),
      exportCard({
        title: 'Underskrevet fil',
        text: 'Den seneste udgivelse som JSON, med begge underskrifter.',
        label: 'Hent JSON',
        run: downloadSigned,
      }),
      exportCard({
        title: 'Statistik',
        text: 'Besøg, kilder, sider og handlinger per dag, som en CSV-fil. Åbnes på denne enhed med holdets nøgle.',
        label: 'Hent statistik',
        run: downloadStats,
      }),
    ),
  );
}
