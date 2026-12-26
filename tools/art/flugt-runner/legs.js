import { SHIN, THIGH, drawn, line, num, rad, shape } from './paint.js';

const shoePoints = [
  [-9, -2],
  [13, -2],
  [16, 13],
  [-12, 13],
];

const legGeometry = ([hx, hy], thigh, bend) => {
  const knee = [hx + THIGH * Math.sin(rad(thigh)), hy + THIGH * Math.cos(rad(thigh))];
  const shinAngle = thigh - bend;
  const ankle = [
    knee[0] + SHIN * Math.sin(rad(shinAngle)),
    knee[1] + SHIN * Math.cos(rad(shinAngle)),
  ];
  return { knee, ankle, shinAngle };
};

const shoe = (random, [ax, ay], tilt, color) => {
  const turn = rad(tilt);
  const points = shoePoints.map(([x, y]) => [
    ax + x * Math.cos(turn) - y * Math.sin(turn),
    ay + x * Math.sin(turn) + y * Math.cos(turn),
  ]);
  return shape(drawn(points, random, 6, 0.6), color, 3);
};

export const leg = (random, hip, thigh, bend, color) => {
  const { knee, ankle, shinAngle } = legGeometry(hip, thigh, bend);
  const d = `M${num(hip[0])},${num(hip[1])}L${num(knee[0])},${num(knee[1])}L${num(ankle[0])},${num(ankle[1])}`;
  return line(d, 7.4) + shoe(random, ankle, Math.max(-50, Math.min(40, -shinAngle * 0.6)), color);
};

export const lowestFoot = (hip, thigh, bend) => legGeometry(hip, thigh, bend).ankle[1] + 13;
