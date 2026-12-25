import { decode, encode } from '../core/base64url.js';

export function supported() {
  return (
    window.isSecureContext === true &&
    typeof window.PublicKeyCredential === 'function' &&
    typeof navigator.credentials?.create === 'function' &&
    typeof navigator.credentials?.get === 'function'
  );
}

function descriptors(list) {
  return (list ?? []).map(item => ({ ...item, id: decode(item.id) }));
}

function extensionsIn(extensions) {
  const first = extensions?.prf?.eval?.first;
  if (typeof first !== 'string') return extensions;
  return { ...extensions, prf: { eval: { first: decode(first) } } };
}

function creationOptions(json) {
  return {
    ...json,
    challenge: decode(json.challenge),
    user: { ...json.user, id: decode(json.user.id) },
    excludeCredentials: descriptors(json.excludeCredentials),
    extensions: extensionsIn(json.extensions),
  };
}

function requestOptions(json) {
  return {
    ...json,
    challenge: decode(json.challenge),
    allowCredentials: descriptors(json.allowCredentials),
    extensions: extensionsIn(json.extensions),
  };
}

function prfOutput(results) {
  const first = results?.prf?.results?.first;
  if (first instanceof ArrayBuffer) return new Uint8Array(first.slice(0));
  if (ArrayBuffer.isView(first)) {
    return new Uint8Array(
      first.buffer.slice(first.byteOffset, first.byteOffset + first.byteLength),
    );
  }
  return null;
}

function extensionsOut(results) {
  if (!results?.prf) return {};
  return typeof results.prf.enabled === 'boolean'
    ? { prf: { enabled: results.prf.enabled } }
    : { prf: {} };
}

function identity(credential) {
  return {
    id: credential.id,
    rawId: encode(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment ?? null,
  };
}

function extensionResults(credential) {
  return typeof credential.getClientExtensionResults === 'function'
    ? credential.getClientExtensionResults()
    : {};
}

function present(credential) {
  if (!credential) throw new DOMException('Ingen passkey', 'NotAllowedError');
  return credential;
}

export async function register(options) {
  const credential = present(
    await navigator.credentials.create({ publicKey: creationOptions(options) }),
  );
  const answer = credential.response;
  const extensions = extensionResults(credential);
  return {
    response: {
      ...identity(credential),
      response: {
        clientDataJSON: encode(answer.clientDataJSON),
        attestationObject: encode(answer.attestationObject),
        transports: typeof answer.getTransports === 'function' ? answer.getTransports() : [],
      },
      clientExtensionResults: extensionsOut(extensions),
    },
    prf: prfOutput(extensions),
  };
}

export async function authenticate(options, signal) {
  const request = { publicKey: requestOptions(options) };
  if (signal) request.signal = signal;
  const credential = present(await navigator.credentials.get(request));
  if (signal?.aborted) throw new DOMException('Afbrudt', 'AbortError');
  const answer = credential.response;
  const extensions = extensionResults(credential);
  return {
    response: {
      ...identity(credential),
      response: {
        clientDataJSON: encode(answer.clientDataJSON),
        authenticatorData: encode(answer.authenticatorData),
        signature: encode(answer.signature),
        userHandle: answer.userHandle ? encode(answer.userHandle) : null,
      },
      clientExtensionResults: extensionsOut(extensions),
    },
    prf: prfOutput(extensions),
  };
}
