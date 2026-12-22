import { symbolImage } from '../game/art.js';
import { INK, bake, dot, paint } from './draw.js';

const mouse = ctx => {
  paint(ctx, 'M40 132C14 140 6 122 20 112', null, 7);
  paint(ctx, 'M40 132C14 140 6 122 20 112', null, 3, '#f0a9a0');
  dot(ctx, 34, 44, 21, 23, '#a9b2c4', 3.2);
  dot(ctx, 88, 44, 21, 23, '#a9b2c4', 3.2);
  dot(ctx, 35, 46, 11, 13, '#f0a9a0');
  dot(ctx, 87, 46, 11, 13, '#f0a9a0');
  paint(ctx, 'M48 146L46 154H34M74 146L76 154H88', null, 6);
  paint(ctx, 'M30 118C30 92 44 86 61 86S92 92 92 118S80 150 61 150S30 144 30 118Z', '#a9b2c4', 3.2);
  paint(
    ctx,
    'M44 124C44 106 50 102 61 102S78 106 78 124S70 143 61 143S44 140 44 124Z',
    '#f9f3e8',
    0,
  );
  paint(ctx, 'M24 72C24 50 40 40 61 40S98 50 98 72C98 88 80 98 61 98S24 88 24 72Z', '#b7bfcf', 3.2);
  paint(ctx, 'M32 92C48 102 76 102 91 92L88 104C74 111 48 111 35 104Z', '#ff632c', 3);
  paint(ctx, 'M78 104L94 122L80 124L72 107Z', '#ff632c', 3);
  dot(ctx, 47, 67, 4.2, 5.4, INK);
  dot(ctx, 75, 67, 4.2, 5.4, INK);
  dot(ctx, 48.4, 65, 1.5, 1.8, '#fff');
  dot(ctx, 76.4, 65, 1.5, 1.8, '#fff');
  dot(ctx, 61, 77, 5.6, 4.4, '#e0705c', 2.4);
  paint(ctx, 'M52 85Q57 90 61 85Q65 90 70 85', null, 2.6);
  paint(ctx, 'M57 88V93H65V88', '#fff9ee', 2);
  paint(ctx, 'M34 76L14 72M34 81L15 84M88 76L108 72M88 81L107 84', null, 2);
  paint(ctx, 'M33 116L22 128M89 116L99 106', null, 6);
};

const snowman = ctx => {
  paint(ctx, 'M22 88L6 72M10 76L3 80M98 88L114 70M110 75L117 78', null, 4.6, '#3f9b6b');
  dot(ctx, 60, 122, 42, 33, '#ffe27f', 3.2);
  paint(ctx, 'M20 130C30 158 90 158 100 130C84 146 38 146 20 130Z', '#f0c84a', 0);
  dot(ctx, 60, 122, 42, 33, null, 3.2);
  dot(ctx, 60, 84, 32, 26, '#ffe27f', 3.2);
  paint(ctx, 'M30 92C42 106 78 106 90 92C82 112 38 112 30 92Z', '#f0c84a', 0);
  dot(ctx, 60, 48, 27, 25, '#ffe27f', 3.2);
  paint(ctx, 'M41 34C48 26 58 26 64 29', null, 5, '#fff0a8');
  paint(ctx, 'M36 68C50 77 70 77 85 68L87 78C70 87 50 87 34 78Z', '#d14e32', 3);
  paint(ctx, 'M78 76L92 100L80 104L70 81Z', '#d14e32', 3);
  paint(ctx, 'M32 30L88 26L84 14L74 17L70 2L44 5L43 20L29 21Z', '#a8def8', 3);
  paint(ctx, 'M44 13L71 10', null, 2.4, '#fff9ee');
  dot(ctx, 50, 45, 3.7, 4.8, INK);
  dot(ctx, 71, 44, 3.7, 4.8, INK);
  paint(ctx, 'M60 50C70 47 84 50 92 56C82 61 68 62 60 57Z', '#d14e32', 2.8);
  paint(ctx, 'M86 53C89 54 91 55 92 56C90 57 88 58 86 58Z', '#fff9ee', 0);
  paint(ctx, 'M45 60Q51 67 59 65', null, 2.8);
  dot(ctx, 60, 86, 3.4, 3.4, INK);
  dot(ctx, 60, 112, 3.4, 3.4, INK);
  dot(ctx, 60, 128, 3.4, 3.4, INK);
};

const OWN = { mus: mouse, smoermand: snowman };

export const createFolk = async (id, scale) => {
  const drawn = await symbolImage('folk', id, scale).catch(() => null),
    sheet = bake(120, 164, scale, ctx => {
      if (drawn) ctx.drawImage(drawn, 0, 0, 120, 160);
      else OWN[id](ctx);
    });
  return (ctx, x, y, { size = 0.6, flip = false, turn = 0, sx = 1, sy = 1 } = {}) => {
    ctx.save();
    ctx.translate(x, y);
    if (turn) ctx.rotate(turn);
    ctx.scale(size * sx * (flip ? -1 : 1), size * sy);
    ctx.drawImage(sheet, -60, -155, 120, 164);
    ctx.restore();
  };
};
