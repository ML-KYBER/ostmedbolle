const DAYS = ['nytaar', 'fastelavn', 'paaske', 'sankthans'];
const DAY = 864e5;

export const easterSunday = year => {
  const golden = year % 19;
  const century = Math.floor(year / 100);
  const yearOfCentury = year % 100;
  const skippedLeapYears = century - Math.floor(century / 4);
  const moonShift = Math.floor((century - Math.floor((century + 8) / 25) + 1) / 3);
  const epact = (19 * golden + skippedLeapYears - moonShift + 15) % 30;
  const leapYears = 2 * (century % 4) + 2 * Math.floor(yearOfCentury / 4);
  const weekday = (32 + leapYears - epact - (yearOfCentury % 4)) % 7;
  const late = Math.floor((golden + 11 * epact + 22 * weekday) / 451);
  const days = epact + weekday - 7 * late + 114;
  return { month: Math.floor(days / 31), day: (days % 31) + 1 };
};

export const dayFor = (year, month, day) => {
  if ((month === 12 && day === 31) || (month === 1 && day === 1)) return 'nytaar';
  if (month === 6 && day === 23) return 'sankthans';
  const easter = easterSunday(year);
  const easterDay = Date.UTC(year, easter.month - 1, easter.day) / DAY;
  const today = Date.UTC(year, month - 1, day) / DAY;
  if (today >= easterDay - 49 && today <= easterDay - 48) return 'fastelavn';
  if (today >= easterDay - 7 && today <= easterDay + 1) return 'paaske';
  return null;
};

const copenhagenDate = now => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Copenhagen',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    })
      .formatToParts(now)
      .map(part => [part.type, +part.value]),
  );
  return [parts.year, parts.month, parts.day];
};

export const todaysDay = (now, search) => {
  const wish = new URLSearchParams(search).get('dag');
  return DAYS.includes(wish) ? wish : dayFor(...copenhagenDate(now));
};
