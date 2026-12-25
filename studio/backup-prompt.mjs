import fs from 'node:fs';
import path from 'node:path';

const projectDir = path.dirname(import.meta.dirname);

export function stop(text, code = 1) {
  console.error(text);
  process.exit(code);
}

function comparable(text) {
  return process.platform === 'darwin' ? text.toLowerCase() : text;
}

function realTarget(target) {
  let probe = path.resolve(target);
  while (!fs.existsSync(probe)) probe = path.dirname(probe);
  return path.join(fs.realpathSync.native(probe), path.relative(probe, path.resolve(target)));
}

export function insideProject(target) {
  const project = comparable(fs.realpathSync.native(projectDir));
  const relative = path.relative(project, comparable(realTarget(target)));
  return relative === '' || !(relative === '..' || relative.startsWith(`..${path.sep}`));
}

export function askHidden(question) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY) {
      reject(new Error('tty'));
      return;
    }
    let text = '';
    const done = () => {
      input.setRawMode(false);
      input.pause();
      input.off('data', onData);
      process.stderr.write('\n');
    };
    const onData = chunk => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          done();
          resolve(text);
          return;
        }
        if (char === '\u0003') {
          done();
          reject(new Error('afbrudt'));
          return;
        }
        text = char === '\u007f' || char === '\b' ? text.slice(0, -1) : text + char;
      }
    };
    process.stderr.write(question);
    input.setRawMode(true);
    input.setEncoding('utf8');
    input.on('data', onData);
    input.resume();
  });
}
