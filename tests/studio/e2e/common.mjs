import { createStudioSuite } from '../../support/studio/suite.mjs';

export const { check, finish } = createStudioSuite();

export const AUTHENTICATOR = {
  protocol: 'ctap2',
  ctap2Version: 'ctap2_1',
  transport: 'internal',
  hasResidentKey: true,
  hasUserVerification: true,
  isUserVerified: true,
  hasPrf: true,
  automaticPresenceSimulation: true,
};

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
