import { normaliseLink, parseDecimal, priceOrNull, tomorrow } from './typed-values.js';

const FIELDS = ['bolle', 'smor', 'ost', 'kaffe', 'sodt'];
const FIRST_DATE = '2015-01-01';

function validScore(value) {
  return Number.isFinite(value) && value >= 0 && value <= 7 && value * 2 === Math.floor(value * 2);
}

function validDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text ?? '')) return false;
  const real = new Date(`${text}T12:00:00Z`);
  return (
    !Number.isNaN(real.getTime()) &&
    real.toISOString().slice(0, 10) === text &&
    text >= FIRST_DATE &&
    text <= tomorrow()
  );
}

function priceProblem(text) {
  const value = parseDecimal(text);
  if (value === null) return false;
  return !(Number.isFinite(value) && value >= 0 && value <= 2000 && decimalsOk(value));
}

function decimalsOk(value) {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}

function placeProblems(ny, add) {
  const name = String(ny.navn ?? '').trim();
  const district = String(ny.by ?? '').trim();
  if (name === '') add('navn', 'Skriv stedets navn.');
  else if (name.length > 60) add('navn', 'Højst 60 tegn.');
  if (district === '') add('by', 'Skriv bydelen.');
  else if (district.length > 40) add('by', 'Højst 40 tegn.');
  const lat = parseDecimal(ny.lat);
  const lon = parseDecimal(ny.lon);
  if (lat === null) add('lat', 'Skriv bredden, eller indsæt et link fra kortet.');
  else if (Number.isNaN(lat)) add('lat', 'Skriv bredden som et tal, fx 55.69.');
  else if (Math.abs(lat) > 90) add('lat', 'Bredden skal ligge mellem -90 og 90.');
  if (lon === null) add('lon', 'Skriv længden, eller indsæt et link fra kortet.');
  else if (Number.isNaN(lon)) add('lon', 'Skriv længden som et tal, fx 12.55.');
  else if (Math.abs(lon) > 180) add('lon', 'Længden skal ligge mellem -180 og 180.');
}

function choiceProblems(choice, add) {
  if (choice?.id) return;
  if (choice?.ny) placeProblems(choice.ny, add);
  else add('sted', 'Vælg et sted, eller tilføj et nyt.');
}

function scoreProblems(scores, add) {
  for (const field of FIELDS) {
    if (!validScore(scores?.[field])) add(field, 'Sæt en karakter.');
  }
}

function detailProblems(details, add) {
  if (!validDate(details.dato)) add('dato', 'Vælg en dato fra 1. januar 2015 til og med i morgen.');
  if (String(details.ostetype ?? '').trim().length > 60) add('ostetype', 'Højst 60 tegn.');
  for (const field of ['pris', 'prisKit']) {
    if (priceProblem(details[field]))
      add(field, 'Skriv en pris fra 0 til 2000 kr. med højst to decimaler.');
  }
  if (String(details.link ?? '').trim() !== '' && !normaliseLink(details.link)) {
    add('link', 'Det ligner ikke et opslag eller en reel på Instagram.');
  }
  if (new TextEncoder().encode(String(details.note ?? '')).length > 3000) {
    add('note', 'Noten er for lang. Skriv den kortere.');
  }
}

export function validateStep(draft, step) {
  const problems = [];
  const add = (field, message) => problems.push({ field, message });
  if (step === 1) choiceProblems(draft.sted, add);
  else if (step === 2) scoreProblems(draft.karakterer, add);
  else if (step === 3) detailProblems(draft.detaljer ?? {}, add);
  return problems;
}

export function placeBody(ny) {
  return {
    navn: String(ny.navn).trim(),
    by: String(ny.by).trim(),
    lat: parseDecimal(ny.lat),
    lon: parseDecimal(ny.lon),
    bun: Number.isInteger(ny.bun) ? ny.bun : 1,
  };
}

export function visitBody(draft, uid) {
  const { karakterer, detaljer } = draft;
  const kind = normaliseLink(detaljer.link);
  const cheese = String(detaljer.ostetype ?? '').trim();
  return {
    uid,
    dato: detaljer.dato,
    bolle: karakterer.bolle,
    smor: karakterer.smor,
    ost: karakterer.ost,
    kaffe: karakterer.kaffe,
    sodt: karakterer.sodt,
    ostetype: cheese === '' ? null : cheese,
    pris: priceOrNull(detaljer.pris),
    prisKit: priceOrNull(detaljer.prisKit),
    link: kind ? kind.link : null,
    note: null,
  };
}
