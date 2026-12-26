const GRADES = ['bolle', 'smor', 'ost'];

const visitsOf = places =>
  places.flatMap(place =>
    (place.besog ?? []).map(visit => ({
      navn: place.navn,
      by: place.by,
      slug: place.slug,
      dato: visit.dato,
      bolle: visit.bolle,
      smor: visit.smor,
      ost: visit.ost,
      bmo: visit.bmo,
      pris: visit.pris,
    })),
  );

const full = value => typeof value === 'number' && value >= 6;

const oncePerPlace = visits => [...new Map(visits.map(visit => [visit.slug, visit])).values()];

const readSixes = places => {
  const visits = visitsOf(places).filter(visit =>
    GRADES.every(grade => typeof visit[grade] === 'number'),
  );
  const lists = Object.fromEntries(
    GRADES.map(grade => [grade, oncePerPlace(visits.filter(visit => full(visit[grade])))]),
  );
  const triple = visits.find(visit => GRADES.every(grade => full(visit[grade]))) ?? null;
  const short = visit => GRADES.reduce((sum, grade) => sum + Math.max(0, 6 - visit[grade]), 0);
  const closest = [...visits].sort((a, b) => short(a) - short(b))[0] ?? null;
  return { visits, lists, triple, closest };
};

export const loadSixes = async () => {
  try {
    const { steder } = await import('../../kort/js/places/place-data.js');
    return readSixes(steder);
  } catch (error) {
    return readSixes([]);
  }
};
