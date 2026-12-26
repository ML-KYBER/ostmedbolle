import crypto from 'node:crypto';
import { studioBuild } from '../../support/studio/server.mjs';
import { createStudioSuite } from '../../support/studio/suite.mjs';

export const { check, finish } = createStudioSuite();

export const build = studioBuild();

export const b64 = bytes => Buffer.from(bytes).toString('base64');

export const sha256 = data => crypto.createHash('sha256').update(data).digest();
