const LEAST_LENGTH = 0.8;
const FACE_EDGE = 0.98;

export const createButterStroke = ({ stage, ray, butter }) => {
  const { paint, frame } = butter.userData.hand;
  let last = null;

  const onFace = point => {
    const at = ray.onPlane(butter, frame.y, point.x, point.y);
    return at && [at.x / frame.radius, at.z / frame.radius];
  };

  return {
    begin: () => {
      last = null;
      paint.begin();
    },
    paintTo: point => {
      if (!paint.live || frame.whole) return;
      const at = onFace(point);
      if (!at) return;
      if (Math.hypot(at[0], at[1]) > FACE_EDGE) {
        last = null;
        return;
      }
      paint.segment(last ?? at, at);
      last = at;
      stage.wake();
    },
    isLongEnough: () => frame.whole || paint.length >= LEAST_LENGTH,
  };
};
