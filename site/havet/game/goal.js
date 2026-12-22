import { GOALS } from './lines.js';
import { distance, placeOf, windName } from './places.js';
import { isDone, isFound, sea, sixes } from './state.js';

const GRADE_ISLES = ['ost', 'smoer', 'hvede'];
const EXTRAS = ['sael', 'vrag', 'storm'];

const nearest = (ids, from) =>
  ids.map(id => placeOf(id)).sort((a, b) => distance(a, from) - distance(b, from))[0] ?? null;

const lineFor = id => {
  const goal = GOALS[id];
  return isFound(id) || !goal.far ? goal.short : goal.far;
};

export const openMissions = () => [
  ...['fyr', ...GRADE_ISLES].filter(id => !isDone(id)),
  ...EXTRAS.filter(id => !isDone(id)),
  ...(isDone('seks') ? [] : ['seks']),
];

export const storyGoal = from => {
  if (!isDone('fyr')) return placeOf('fyr');
  const grades = GRADE_ISLES.filter(id => !isDone(id));
  if (grades.length) return nearest(grades, from);
  if (!isDone('seks')) return placeOf('seks');
  return nearest(
    EXTRAS.filter(id => !isDone(id)),
    from,
  );
};

export const createGoal = () => {
  let course = null,
    task = null;

  const current = from => {
    if (task) return task;
    if (course) return { ...course, short: course.short ?? GOALS.course.short(course.name) };
    const place = storyGoal(from);
    if (!place)
      return { id: 'free', x: null, z: null, short: GOALS.free.short, how: GOALS.free.how };
    return {
      id: place.id,
      x: place.x,
      z: place.z,
      short: lineFor(place.id),
      how: GOALS[place.id].how,
    };
  };

  return {
    current,
    setCourse(place) {
      course = place && {
        id: place.id,
        name: place.name,
        x: place.x,
        z: place.z,
        short: isFound(place.id) ? null : lineFor(place.id),
        how: GOALS[place.id]?.how ?? GOALS.free.how,
      };
    },
    setTask(value) {
      task = value;
    },
    get course() {
      return course;
    },
    get task() {
      return task;
    },
  };
};

export const progressLine = () => ({
  sixes: sixes(),
  found: sea().found.length,
  missions: Object.keys(sea().done).length,
});

export const towards = (place, from) => windName(from, place);
