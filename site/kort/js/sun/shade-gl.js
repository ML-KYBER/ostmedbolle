const SAMPLES = 4;

export const createProgram = (gl, vertexSource, fragmentSource) => {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexSource],
    [gl.FRAGMENT_SHADER, fragmentSource],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, `#version 300 es\nprecision highp float;\n${source}`);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program));
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(program, i);
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
};

export const createMask = gl => {
  const smooth = gl.createFramebuffer();
  const flat = gl.createFramebuffer();
  const samples = gl.createRenderbuffer();
  const texture = gl.createTexture();
  const mostSamples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R8, gl.SAMPLES)[0] ?? 0;
  let width = 0;
  let height = 0;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, name, value);

  return {
    texture,
    resize(newWidth, newHeight) {
      if (newWidth === width && newHeight === height) return;
      [width, height] = [newWidth, newHeight];
      gl.bindRenderbuffer(gl.RENDERBUFFER, samples);
      gl.renderbufferStorageMultisample(
        gl.RENDERBUFFER,
        Math.min(SAMPLES, mostSamples),
        gl.R8,
        width,
        height,
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, smooth);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, samples);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, flat);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    },
    begin() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, smooth);
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    finish() {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, smooth);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    },
    dispose() {
      gl.deleteFramebuffer(smooth);
      gl.deleteFramebuffer(flat);
      gl.deleteRenderbuffer(samples);
      gl.deleteTexture(texture);
    },
  };
};
