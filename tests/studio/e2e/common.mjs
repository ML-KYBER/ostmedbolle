import { createStudioSuite } from '../../support/studio/suite.mjs';

export const { check, finish } = createStudioSuite();

export const shared = {};

export const throws = fn => {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
};

export const attempt = fn => {
  try {
    return fn();
  } catch {
    return null;
  }
};
