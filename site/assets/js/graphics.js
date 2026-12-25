export const canDraw = (kinds = ['webgl2', 'webgl']) => {
  const probe = document.createElement('canvas');
  for (const kind of kinds) {
    const gl = probe.getContext(kind);
    if (!gl) continue;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  }
  return false;
};

export const drawOrList = async (draw, showList) => {
  if (!canDraw()) return showList(false);
  try {
    await draw();
  } catch {
    showList(true);
  }
};
