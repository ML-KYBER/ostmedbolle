export const policy = window.trustedTypes
  ? trustedTypes.createPolicy('bmo', {
      createHTML: markup => markup,
      createScriptURL: url => {
        if (/^assets\/js\/games\/views\/[a-z]+\.js\?v=\d+$/.test(url)) return url;
        throw new TypeError('script url');
      },
    })
  : null;

export const trustedHTML = markup => (policy ? policy.createHTML(markup) : markup);
