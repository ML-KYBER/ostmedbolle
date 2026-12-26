import { HOUSE, SIMULATOR } from './pages.mjs';

export const near = (a, b, tol = 1.5) => Math.abs(a - b) <= tol;

const touches = (a, house) => a.x < house.r && a.r > house.x && a.y < house.b && a.b > house.y;

export const headChecks = check => {
  const simulatorChecks = (label, m) => {
    check(
      label + ' top bar starts at the top',
      near(m.bar.y, 0) && near(m.bar.x, 0),
      JSON.stringify(m.bar),
    );
    check(label + ' top bar is no taller than 4.5 rem', m.bar.h <= 72 + 3, JSON.stringify(m.bar));
    check(label + ' way back goes to the town', m.logoHref === '/', m.logoHref);
    check(label + ' has the Menu', !!m.menu && m.menu.w > 40);
    check(
      label + ' logo and Menu are on screen',
      !!m.logo && !!m.menu && m.logo.x >= 0 && m.menu.r <= m.iw + 1,
      JSON.stringify([m.logo, m.menu]),
    );
    check(label + ' the title is Bollesimulatoren', m.h1Words === 'Bollesimulatoren', m.h1Words);
    check(
      label + ' the stage fills the window and does not scroll',
      m.main.w >= m.iw - 1 && m.sh <= m.ih + 1,
      JSON.stringify([m.main, m.sh, m.ih]),
    );
    check(
      label + ' the first heading is on screen',
      !!m.heading &&
        m.heading.x >= 0 &&
        m.heading.r <= m.iw + 1 &&
        m.heading.y >= 0 &&
        m.heading.b <= m.ih + 1,
      JSON.stringify(m.heading),
    );
  };

  const skyChecks = (label, name, m) => {
    const apart = (a, b) =>
      !a || !b || a.r + 4 <= b.x || b.r + 4 <= a.x || a.b + 4 <= b.y || b.b + 4 <= a.y;
    check(
      label + ' the cloud is drawn',
      !!m.cloud && m.cloud.r > m.cloud.x,
      JSON.stringify(m.cloud),
    );
    if (m.cloud) {
      check(
        label + ' cloud stays off the house',
        apart(m.cloud, m.house),
        JSON.stringify([m.cloud, m.house]),
      );
      check(
        label + ' cloud stays off the title',
        apart(m.cloud, m.h1Text),
        JSON.stringify([m.cloud, m.h1Text]),
      );
      check(
        label + ' cloud stays off the lede',
        apart(m.cloud, m.leadText),
        JSON.stringify([m.cloud, m.leadText]),
      );
      check(
        label + ' cloud stays off the logo',
        apart(m.cloud, m.logo),
        JSON.stringify([m.cloud, m.logo]),
      );
      check(
        label + ' cloud stays off the Menu',
        apart(m.cloud, m.menu),
        JSON.stringify([m.cloud, m.menu]),
      );
      check(
        label + ' cloud is in the top bar band',
        m.cloud.y >= 0 && m.cloud.b <= m.bar.b,
        JSON.stringify([m.cloud, m.bar]),
      );
    }
    check(
      label + ' first block sits 24 px under the ground line',
      near(m.firstGap, 24, 3),
      m.firstGap,
    );
  };

  const houseChecks = (label, name, m) => {
    check(
      label + ' the page house is in the head',
      !!m.house && m.house.image.includes(`/huse/${HOUSE[name]}${m.dark ? '-nat' : ''}.svg`),
      m.house && m.house.image,
    );
    if (!m.house) return;
    check(
      label + ' house does not touch the title',
      !touches(m.h1Text, m.house),
      JSON.stringify([m.house, m.h1Text]),
    );
    const lead = m.leadText;
    if (lead)
      check(
        label + ' house does not touch the lede',
        !touches(lead, m.house),
        JSON.stringify([m.house, lead]),
      );
    check(
      label + ' house stands on the ground line',
      near(m.house.b, m.hero.b - 12.8, 2),
      `${m.house.b} ${m.hero.b}`,
    );
  };

  const sectionChecks = (label, name, m, phone) => {
    check(label + ' no sideways scroll', m.sw <= m.iw + 1, `${m.sw} > ${m.iw}`);
    check(label + ' no caps text', m.caps.length === 0, m.caps.join(','));
    if (name === 'regnskab') return;
    if (name === SIMULATOR) return simulatorChecks(label, m);
    skyChecks(label, name, m);
    check(
      label + ' top bar is the full window width',
      near(m.bar.x, 0) && near(m.bar.w, m.iw),
      JSON.stringify(m.bar),
    );
    check(
      label + ' top bar starts at the top and is 4 or 4.5 rem tall',
      near(m.bar.y, 0) && (near(m.bar.h, 72, 3) || near(m.bar.h, 64, 3)),
      JSON.stringify(m.bar),
    );
    check(label + ' way back goes to the town', m.logoHref === '/', m.logoHref);
    check(label + ' has the Menu', !!m.menu && m.menu.w > 40);
    check(label + ' column is at most 72rem', m.main.w <= 1152 + 1, m.main.w);
    check(label + ' title is 77 px on a computer', phone || near(m.h1Size, 76.8, 0.6), m.h1Size);
    check(
      label + ' sky and ground are drawn',
      /gradient/.test(m.sky) && /huse\/(sky|sky-nat)\.svg/.test(m.sky),
      m.sky,
    );
    check(
      label + ' sky follows the mode',
      m.dark ? /radial-gradient/.test(m.sky) && /maane/.test(m.sky) : /sol\.svg/.test(m.sky),
      m.sky.slice(0, 120),
    );
    if (phone) return check(label + ' phones leave the house out', !m.house);
    houseChecks(label, name, m);
  };

  return { sectionChecks, skyChecks, touches };
};
