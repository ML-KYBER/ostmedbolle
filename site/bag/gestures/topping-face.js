export const createFace = (stage, ray) => {
  const { bun } = stage;
  const { topping } = bun.userData.parts;
  const { hand } = topping.userData;
  const { rest } = hand;
  const stack = topping.parent;

  const radius = () => {
    const { face, form } = bun.userData;
    return face.whole ? form.radius * 0.72 : face.radius;
  };

  return {
    stack,
    hand,
    radius,
    get level() {
      return rest.level;
    },
    get floor() {
      return rest.level + 0.014 * rest.scale;
    },
    at: point => {
      const at = ray.onPlane(stack, rest.level, point.x, point.y);
      if (!at) return null;
      return { x: at.x, z: at.z, isInside: Math.hypot(at.x, at.z) <= radius() * 1.02 };
    },
    onTopping: ({ x, z }) => ({
      x: (x - topping.position.x) / rest.scale,
      z: (z - topping.position.z) / rest.scale,
    }),
  };
};
