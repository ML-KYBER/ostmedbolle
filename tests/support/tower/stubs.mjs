export const countSounds = () => {
  window.__sounds = 0;
  for (const kind of ['OscillatorNode', 'AudioBufferSourceNode']) {
    const proto = window[kind]?.prototype;
    if (!proto) continue;
    const original = proto.start;
    proto.start = function (...rest) {
      window.__sounds++;
      return original.apply(this, rest);
    };
  }
};

export const shareSheet = () => {
  window.__shared = null;
  Object.defineProperty(navigator, 'canShare', {
    configurable: true,
    value: data => Boolean(data && data.files && data.files.length),
  });
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value: async data => {
      const out = { title: data.title, text: data.text, url: data.url };
      const file = data.files && data.files[0];
      if (file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = '';
        for (let i = 0; i < bytes.length; i += 8192)
          binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        const picture = await createImageBitmap(file);
        out.file = {
          name: file.name,
          type: file.type,
          size: file.size,
          sig: Array.from(bytes.slice(0, 8)),
          w: picture.width,
          h: picture.height,
          b64: btoa(binary),
        };
      }
      window.__shared = out;
    },
  });
};

export const dismissedSheet = () => {
  window.__shareCalls = 0;
  window.__copied = null;
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value: async () => {
      window.__shareCalls++;
      throw new DOMException('cancelled', 'AbortError');
    },
  });
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async text => {
        window.__copied = text;
      },
    },
  });
};

export const clipboardOnly = () => {
  window.__copied = null;
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async text => {
        window.__copied = text;
      },
    },
  });
};

/** Audio that only wakes inside a tap, as on a phone. */
export const gatedAudio = () => {
  const resume = AudioContext.prototype.resume;
  window.__resumeCalls = [];
  AudioContext.prototype.resume = function () {
    const active = navigator.userActivation ? navigator.userActivation.isActive : true;
    window.__resumeCalls.push(active);
    return active ? resume.call(this) : new Promise(() => {});
  };
};
