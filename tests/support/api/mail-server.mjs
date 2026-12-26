import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';
import { TLSSocket } from 'node:tls';
import { needs } from './endpoint.mjs';
import { emptyFolder } from '../server.mjs';

/** A stand-in for the mail provider on this computer, so that no test can send a mail. */

const fromBase64 = text => Buffer.from(text, 'base64').toString();

/** A certificate for 127.0.0.1 that only the test trusts, when it says so. */
export const selfSigned = () => {
  needs('openssl', 'OpenSSL');
  const folder = emptyFolder('certificate');
  const [config, key, certificate] = ['config', 'key', 'pem'].map(end =>
    path.join(folder, `local.${end}`),
  );
  writeFileSync(
    config,
    '[req]\ndistinguished_name = dn\nx509_extensions = v3\nprompt = no\n' +
      '[dn]\nCN = 127.0.0.1\n' +
      '[v3]\nsubjectAltName = IP:127.0.0.1\nbasicConstraints = CA:TRUE\n',
  );
  const request = 'req -x509 -newkey rsa:2048 -nodes -days 2'.split(' ');
  execFileSync('openssl', [...request, '-config', config, '-keyout', key, '-out', certificate], {
    stdio: 'ignore',
  });
  return { certificate, key };
};

const eachLine = (socket, handle) => {
  let waiting = '';
  const read = chunk => {
    waiting += chunk;
    for (let end = waiting.indexOf('\r\n'); end >= 0; end = waiting.indexOf('\r\n')) {
      const line = waiting.slice(0, end);
      waiting = waiting.slice(end + 2);
      handle(line);
    }
  };
  socket.on('data', read).on('error', () => {});
  return () => socket.off('data', read);
};

/** One connection: what the client did is written down in `session`. */
const talk = (socket, tlsOptions, password, session) => {
  let out = socket;
  let stopReading;
  let next = null;
  let body = null;
  const say = text => out.write(`${text}\r\n`);

  const takeData = line => {
    if (line !== '.') return void body.push(`${line}\r\n`);
    session.data = body.join('');
    body = null;
    say('250 queued');
  };

  const askForLogin = () => {
    say('334 VXNlcm5hbWU6');
    next = user => {
      session.user = fromBase64(user);
      say('334 UGFzc3dvcmQ6');
      next = given => {
        session.loggedIn = session.tls && fromBase64(given) === password;
        say(session.loggedIn ? '235 ok' : '535 no');
      };
    };
  };

  const startTls = () => {
    say('220 go');
    stopReading();
    out = new TLSSocket(socket, { isServer: true, ...tlsOptions });
    session.tls = true;
    stopReading = eachLine(out, command);
  };

  const command = line => {
    if (body) return takeData(line);
    if (next) {
      const answer = next;
      next = null;
      return answer(line);
    }
    const upper = line.toUpperCase();
    if (upper.startsWith('EHLO')) say('250-test\r\n250 AUTH PLAIN LOGIN');
    else if (upper === 'STARTTLS') startTls();
    else if (upper === 'AUTH LOGIN') askForLogin();
    else if (upper.startsWith('MAIL FROM:')) {
      session.from = line.slice(10);
      say(session.loggedIn ? '250 ok' : '530 login');
    } else if (upper.startsWith('RCPT TO:')) {
      session.to = line.slice(8);
      say('250 ok');
    } else if (upper === 'DATA') {
      body = [];
      say('354 send');
    } else if (upper === 'QUIT') out.end('221 bye\r\n');
    else say('500 what');
  };

  stopReading = eachLine(socket, command);
  say('220 test ready');
};

export const startMailServer = async ({ certificate, key }, password) => {
  const tlsOptions = { cert: readFileSync(certificate), key: readFileSync(key) };
  const sessions = [];
  const server = createServer(socket => {
    const session = {
      tls: false,
      user: null,
      loggedIn: false,
      from: null,
      to: null,
      data: null,
    };
    sessions.push(session);
    talk(socket, tlsOptions, password, session);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { port: server.address().port, sessions, stop: () => server.close() };
};
