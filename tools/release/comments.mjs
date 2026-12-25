import { parse } from 'acorn';
import postcss from 'postcss';

const inScript = text => {
  const found = [];
  parse(text, {
    ecmaVersion: 'latest',
    sourceType: 'module',
    onComment: (_block, _value, start, end) => found.push([start, end]),
  });
  return found;
};

const inStylesheet = text => {
  const found = [];
  postcss.parse(text).walkComments(({ source }) => {
    found.push([source.start.offset, source.end.offset]);
  });
  return found;
};

/** Takes the ranges out. A line that held nothing else goes with them. */
const without = (text, ranges) => {
  let kept = '';
  let from = 0;
  for (const [start, end] of ranges) {
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const lineEnd = text.indexOf('\n', end);
    const alone =
      !text.slice(lineStart, start).trim() &&
      !text.slice(end, lineEnd < 0 ? undefined : lineEnd).trim();
    if (alone) {
      kept += text.slice(from, Math.max(from, lineStart));
      from = lineEnd < 0 ? text.length : lineEnd + 1;
    } else {
      kept += text.slice(from, start).trimEnd();
      from = end;
    }
  }
  return kept + text.slice(from);
};

const script = text => without(text, inScript(text));
const stylesheet = text => without(text, inStylesheet(text));

const page = html =>
  html
    .replace(/(?<=<script>).*?(?=<\/script>)/gs, script)
    .replace(/(?<=<style>).*?(?=<\/style>)/gs, stylesheet);

/** Comments are for those who read the source, so a visitor's browser never fetches them. */
export const withoutComments = { '.js': script, '.mjs': script, '.css': stylesheet, '.html': page };
