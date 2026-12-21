'use strict';

const WIDTH = 1200;
const HEIGHT = 26;
const JOINT = 'var(--kant, #D9CBB4)';

module.exports = kit => {
  const { num, seeded, line } = kit;

  const draw = () => {
    const random = seeded(733);
    let kerb = '';
    let flags = '';
    let chips = '';
    for (let x = 34; x < WIDTH - 20; x += 78 + random() * 44) {
      const lean = (random() - 0.5) * 2.4;
      kerb += `M${num(x)},1.5L${num(x + lean)},9`;
    }
    for (let x = 12; x < WIDTH - 10; x += 44 + random() * 36) {
      const lean = (random() - 0.5) * 2;
      flags += `M${num(x)},14L${num(x + lean)},${num(19 + random() * 5)}`;
      if (random() < 0.22)
        chips += `M${num(x + 12)},${num(17 + random() * 4)}h${num(5 + random() * 6)}`;
    }
    const grate = 618;
    return (
      line(kerb, 2, JOINT) +
      line(flags, 2, JOINT, { opacity: '.75' }) +
      line(chips, 1.6, JOINT, { opacity: '.6' }) +
      line(`M${grate},3.2h26v4.4h-26z`, 1.8, JOINT) +
      line(`M${grate + 6.5},3.6v3.6M${grate + 13},3.6v3.6M${grate + 19.5},3.6v3.6`, 1.4, JOINT)
    );
  };

  return [['kantsten', `0 0 ${WIDTH} ${HEIGHT}`, draw, false]];
};
