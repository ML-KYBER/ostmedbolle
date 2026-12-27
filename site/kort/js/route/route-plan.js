export const MAX_STOPS = 5;
const METRES_PER_MINUTE = 80;
export const STAY_CHOICES = [10, 15, 30];
const GOOGLE_POINTS_PHONE = 5;
const GOOGLE_POINTS_COMPUTER = 11;
const DAY = 1440;
const WEEK = DAY * 7;

export const walkMinutes = metres =>
  metres > 0 ? Math.max(1, Math.round(metres / METRES_PER_MINUTE)) : 0;

export const permutations = items => {
  if (items.length < 2) return [items.slice()];
  const result = [];
  items.forEach((item, i) => {
    for (const rest of permutations([...items.slice(0, i), ...items.slice(i + 1)]))
      result.push([item, ...rest]);
  });
  return result;
};

export const combinations = (items, size) => {
  if (size === 0) return [[]];
  if (items.length < size) return [];
  const [first, ...rest] = items;
  return [
    ...combinations(rest, size - 1).map(combo => [first, ...combo]),
    ...combinations(rest, size),
  ];
};

export const clockOf = time => {
  const week = ((time % WEEK) + WEEK) % WEEK;
  return { day: Math.floor(week / DAY), minutes: week % DAY };
};

export const visitCheck = (status, stay) => {
  if (!status) return { kind: 'ukendt' };
  if (!status.open) return { kind: 'lukket', status };
  let left = status.closes - status.minutes;
  if (left > DAY) left -= DAY;
  return left >= stay
    ? { kind: 'aaben', closes: status.closes }
    : { kind: 'lukker', closes: status.closes };
};

export const schedule = ({ order, metres, start, end, startTime, stay, statusAt }) => {
  const legs = [];
  const visits = [];
  let time = startTime;
  let walked = 0;
  let from = start ?? order[0]?.point;
  let reachable = true;
  const walk = to => {
    if (from === to) return { metres: 0, minutes: 0 };
    const distance = metres[from]?.[to];
    if (distance == null) {
      reachable = false;
      return { metres: null, minutes: 0 };
    }
    const leg = { metres: distance, minutes: walkMinutes(distance) };
    walked += distance;
    time += leg.minutes;
    return leg;
  };
  for (const stop of order) {
    legs.push(walk(stop.point));
    const clock = clockOf(time);
    const status = statusAt(stop.place, clock);
    visits.push({
      stop,
      arrival: time,
      check: visitCheck(status && { ...status, minutes: clock.minutes }, stay),
    });
    time += stay;
    from = stop.point;
  }
  const target = typeof end === 'function' ? end(order) : end;
  const endLeg = target == null ? null : walk(target);
  const problems = visits.filter(
    v => v.check.kind === 'lukket' || v.check.kind === 'lukker',
  ).length;
  return {
    order,
    end: target,
    legs,
    visits,
    endLeg,
    metres: walked,
    minutes: time - startTime,
    walkingMinutes: walkMinutes(walked),
    finish: time,
    problems,
    reachable,
  };
};

const better = (a, b) =>
  !b ||
  (a.reachable && !b.reachable) ||
  (a.reachable === b.reachable &&
    (a.problems < b.problems || (a.problems === b.problems && a.metres < b.metres)));

export const bestOrder = ({ stops, ...rest }) => {
  let best = null;
  for (const order of permutations(stops)) {
    const plan = schedule({ order, ...rest });
    if (better(plan, best)) best = plan;
  }
  return best;
};

const sureToBeOpen = plan => plan.visits.every(visit => visit.check.kind === 'aaben');

export const mayBeSuggested = (place, openOnly) => !openOnly || Boolean(place.t);

export const suggest = ({
  pool,
  size,
  metres,
  start,
  startTime,
  stay,
  statusAt,
  openOnly,
  skip = [],
  minutesPerPoint = 12,
}) => {
  const ranked = [];
  for (const combo of combinations(pool, Math.min(size, pool.length))) {
    const key = combo
      .map(stop => stop.slug)
      .sort()
      .join('+');
    if (skip.includes(key)) continue;
    const plan = bestOrder({ stops: combo, metres, start, end: null, startTime, stay, statusAt });
    if (!plan.reachable || (openOnly && !sureToBeOpen(plan))) continue;
    const value =
      combo.reduce((sum, stop) => sum + stop.score, 0) -
      plan.walkingMinutes / minutesPerPoint -
      plan.problems * 100;
    ranked.push({ key, plan, value });
  }
  ranked.sort((a, b) => b.value - a.value);
  return ranked[0] ?? null;
};

const coordinate = point => `${point.lat.toFixed(6)},${point.lon.toFixed(6)}`;

export const appleSupportsStops = userAgent => {
  const match = /OS (\d+)_(\d+)/.exec(userAgent);
  if (!match || /Macintosh/.test(userAgent)) return true;
  const [major, minor] = [+match[1], +match[2]];
  return major > 18 || (major === 18 && minor >= 4);
};

export const handoffLinks = ({ points, fromHere, apple, appleStops = true, phone }) => {
  if (!points.length) return [];
  if (apple) {
    if (!appleStops) return [`https://maps.apple.com/?daddr=${coordinate(points[0])}`];
    const url = new URL('https://maps.apple.com/directions');
    if (!fromHere && points.length > 1) url.searchParams.set('source', coordinate(points[0]));
    const rest = fromHere || points.length === 1 ? points : points.slice(1);
    url.searchParams.set('destination', coordinate(rest[rest.length - 1]));
    for (const point of rest.slice(0, -1)) url.searchParams.append('waypoint', coordinate(point));
    url.searchParams.set('mode', 'walking');
    return [url.href];
  }
  const limit = phone ? GOOGLE_POINTS_PHONE : GOOGLE_POINTS_COMPUTER;
  const google = (origin, route) => {
    const url = new URL('https://www.google.com/maps/dir/');
    url.searchParams.set('api', '1');
    if (origin) url.searchParams.set('origin', coordinate(origin));
    url.searchParams.set('destination', coordinate(route[route.length - 1]));
    if (route.length > 1)
      url.searchParams.set('waypoints', route.slice(0, -1).map(coordinate).join('|'));
    url.searchParams.set('travelmode', 'walking');
    return url.href;
  };
  const links = [];
  let begin = 0;
  if (fromHere || points.length === 1) {
    const part = points.slice(0, limit - 1);
    links.push(google(null, part));
    begin = part.length - 1;
  }
  while (begin < points.length - 1) {
    const part = points.slice(begin, begin + limit);
    links.push(google(part[0], part.slice(1)));
    begin += part.length - 1;
  }
  return links;
};
