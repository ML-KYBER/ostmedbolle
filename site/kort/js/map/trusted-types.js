import { setTrustedTypesPolicy } from '../../lib/maplibre-gl.mjs';

const WORKER_PATHS = ['/kort/lib/maplibre-gl-worker.mjs', '/kort/js/route/route-worker.js'];
let policy = null;

export const installTrustedTypesPolicy = () => {
  if (!window.trustedTypes) return;
  policy = trustedTypes.createPolicy('kort', {
    createScriptURL: url => {
      const parsed = new URL(url, location.href);
      if (parsed.origin === location.origin && WORKER_PATHS.includes(parsed.pathname))
        return parsed.href;
      throw new TypeError('Blokeret script: ' + url);
    },
    createHTML: () => {
      throw new TypeError('HTML er slået fra');
    },
  });
  setTrustedTypesPolicy(policy);
};

export const trustedWorkerUrl = url => (policy ? policy.createScriptURL(url) : url);
