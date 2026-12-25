export default env => {
  const { body, edge, fill, stroke, panes, pane } = env;

  const works = (x, h) => {
    body(x, 330, h);
    edge(x + 330, h);
    for (let i = 0; i < 4; i++)
      fill('roof', [
        [x + i * 82 - 4, h - 4],
        [x + i * 82 + 4, h + 50],
        [x + i * 82 + 86, h - 4],
      ]);
    fill('wall', [
      [x + 40, -20],
      [x + 50, h + 380],
      [x + 80, h + 380],
      [x + 90, -20],
    ]);
    fill('roof', [
      [x + 44, h + 368],
      [x + 44, h + 392],
      [x + 86, h + 392],
      [x + 86, h + 368],
    ]);
    stroke('thin', [
      [x + 47, h + 300],
      [x + 83, h + 300],
    ]);
    panes(x + 100, 230, 130, h, { pitch: 52, storey: 70 });
  };

  const crane = (x, h, reach) => {
    stroke('lines', [
      [x - 26, 60],
      [x - 10, h - 90],
      [x + 10, h - 90],
      [x + 26, 60],
    ]);
    [0.25, 0.5, 0.75].forEach(t =>
      stroke('thin', [
        [x - 26 + 16 * t, 60 + (h - 150) * t],
        [x + 26 - 16 * t, 60 + (h - 150) * (t + 0.22)],
      ]),
    );
    fill('roof', [
      [x - 22, h - 96],
      [x - 22, h - 50],
      [x + 26, h - 50],
      [x + 26, h - 96],
    ]);
    stroke('lines', [
      [x - reach * 0.34, h - 62],
      [x + 4, h - 44],
      [x + reach, h + 40],
    ]);
    stroke('thin', [
      [x + 4, h - 44],
      [x + 4, h],
      [x + reach, h + 40],
    ]);
    stroke('thin', [
      [x + 4, h],
      [x - reach * 0.34, h - 62],
    ]);
    stroke('thin', [
      [x + reach - 6, h + 36],
      [x + reach - 6, h - 150],
    ]);
    fill('roof', [
      [x + reach - 16, h - 150],
      [x + reach - 16, h - 172],
      [x + reach + 4, h - 172],
      [x + reach + 4, h - 150],
    ]);
    pane(x - 6, h - 86, 14, 16, 0.6);
  };

  const mast = (x, h) => {
    stroke('lines', [
      [x, 70],
      [x, h],
    ]);
    [0.5, 0.74].forEach(t =>
      stroke('thin', [
        [x - 46 * (1.3 - t), h * t],
        [x + 46 * (1.3 - t), h * t],
      ]),
    );
    stroke('thin', [
      [x - 60, 96],
      [x, h - 12],
      [x + 60, 96],
    ]);
    fill('roof', [
      [x + 2, h - 2],
      [x + 30, h - 10],
      [x + 2, h - 20],
    ]);
  };

  return { works, mast, crane };
};
