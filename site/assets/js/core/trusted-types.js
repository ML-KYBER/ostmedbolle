const policy = window.trustedTypes
  ? trustedTypes.createPolicy('bmo', { createHTML: markup => markup })
  : null;

export const trustedHTML = markup => (policy ? policy.createHTML(markup) : markup);
