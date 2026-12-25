/** The box of comment lines at the top of a page, as every kind of file writes it. */
export const creditOf = html => {
  const lines = html.split('\n');
  const end = lines.findIndex(line => !(line.startsWith('<!--') && line.endsWith('-->')));
  const box = lines.slice(0, end).map(line => line.slice(4, -3));
  if (!box.some(line => line.trim())) throw new Error('No credit box at the top of index.html');
  const inPage = box.map(line => `<!--${line}-->`).join('\n');
  const inCode = box.map(line => `/*${line}*/`).join('\n');
  return { '.html': inPage, '.css': inCode, '.js': inCode, '.mjs': inCode };
};

export const withCredit = (text, box) =>
  text.startsWith(box) ? text : `${box}\n\n${text.trimStart()}`;
