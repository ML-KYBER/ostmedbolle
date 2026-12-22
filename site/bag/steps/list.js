import * as dej from './dej.js';
import * as haevning from './haevning.js';
import * as ovn from './ovn.js';
import * as skaering from './skaering.js';
import * as smoer from './smoer.js';
import * as ost from './ost.js';
import * as topping from './topping.js';

export const STEPS = [dej, haevning, ovn, skaering, smoer, ost, topping];

const gestures = new Map();

export const loadGesture = id => {
  if (!gestures.has(id))
    gestures.set(
      id,
      import(`../gestures/${id}.js`).catch(() => null),
    );
  return gestures.get(id);
};
