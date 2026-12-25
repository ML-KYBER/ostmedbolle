import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '../..');
export const SITE = path.join(ROOT, 'site');
export const TESTS = path.join(ROOT, 'tests');
export const RESULTS = path.join(ROOT, 'test-results');
