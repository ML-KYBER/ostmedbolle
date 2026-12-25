/* eslint-disable max-lines -- one blocking script: a second one would delay the first paint of every page */
{
  const NS = 'http://www.w3.org/2000/svg';
  const ENTER = 'bmo-dor';
  const LEAVE = 'bmo-hus-ud';
  const FRESH = 20000;
  const LOOK = 1500;
  const COVER = 1.25;
  const PEEK = 400;
  const RUSH = 2.5;
  const html = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const wait = ms => new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
  const fits = scene => {
    const grown = Math.max(innerWidth / scene.w, innerHeight / scene.h);
    return grown < 1.3 && innerWidth / scene.w > 0.6 && innerHeight / scene.h > 0.6;
  };
  const read = key => {
    try {
      return JSON.parse(sessionStorage.getItem(key) || 'null');
    } catch {
      return null;
    }
  };
  const drop = key => {
    try {
      sessionStorage.removeItem(key);
    } catch {
      return;
    }
  };
  const keep = (key, value) => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      drop(key);
    }
  };
  const dress = (node, rules) => {
    for (const [name, value] of Object.entries(rules ?? {})) node.style.setProperty(name, value);
    return node;
  };
  const draw = ([tag, attributes, children]) => {
    const node = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attributes ?? {})) node.setAttribute(name, value);
    node.append(...(children ?? []).map(draw));
    return node;
  };

  const ahead = move => ({
    delay: move.at,
    duration: move.run,
    easing: move.ease || 'linear',
    iterations: move.loop ? Infinity : 1,
    direction: move.swing ? 'alternate' : 'normal',
    fill: move.loop ? 'none' : 'both',
  });
  const mirrored = (from, rate) => move => ({
    delay: (from - move.at - move.run) / rate,
    duration: move.run / rate,
    easing: move.ease || 'linear',
    direction: 'reverse',
    fill: 'both',
  });
  const player = parts => {
    let runs = [];
    const clear = () => {
      for (const run of runs) run.cancel();
      runs = [];
    };
    const play = (timing, now) => {
      clear();
      const start = performance.now() - now;
      runs = parts.map(part => {
        const run = part.node.animate(part.move.k, timing(part.move));
        run.persist();
        run.startTime = start;
        return run;
      });
    };
    return {
      forward: now => play(ahead, now),
      backward: (from, rate) => play(mirrored(from, rate), 0),
      pause: () => {
        for (const run of runs) run.pause();
      },
      rush: rate => {
        for (const run of runs) if (run.playState === 'running') run.updatePlaybackRate(rate);
      },
      clear,
    };
  };

  const createLayer = scene =>
    dress(document.createElement('div'), {
      position: 'fixed',
      left: 0,
      top: 0,
      width: '100%',
      height: `${Math.max(innerHeight, scene.h)}px`,
      margin: 0,
      padding: 0,
      border: 0,
      background: 'none',
      'max-width': 'none',
      'max-height': 'none',
      overflow: 'hidden',
      'z-index': 2147483000,
      'pointer-events': 'none',
    });

  const createFrame = (scene, grown) =>
    dress(document.createElement('div'), {
      position: 'absolute',
      left: `${(innerWidth - scene.w) / 2}px`,
      top: `${(innerHeight - scene.h) / 2}px`,
      width: `${scene.w}px`,
      height: `${scene.h}px`,
      transform: `scale(${Math.max(1, grown)})`,
    });

  const createBuilder = (scene, motions) => {
    const pictures = {};
    const picture = name => {
      const [viewBox, parts] = scene.art[name];
      pictures[name] ??= draw(['svg', { viewBox }, parts]);
      return pictures[name].cloneNode(true);
    };
    const build = (thing, parent) => {
      const { art, box, css, moves, parts } = thing;
      const isPlain = !art || parts;
      const node = isPlain ? document.createElement('div') : picture(art);
      dress(node, {
        position: 'absolute',
        display: 'block',
        left: `${box[0]}px`,
        top: `${box[1]}px`,
        width: `${box[2]}px`,
        height: `${box[3]}px`,
        'max-width': 'none',
        overflow: 'visible',
      });
      if (moves) node.style.willChange = 'transform, opacity';
      dress(node, css);
      if (isPlain && art)
        node.append(dress(picture(art), { position: 'absolute', inset: 0, overflow: 'visible' }));
      for (const move of moves ?? []) motions.push({ node, move, box });
      for (const child of parts ?? []) build(child, node);
      parent.append(node);
    };
    return build;
  };

  const propertyOf = move => ('opacity' in move.k[0] ? 'opacity' : 'transform');

  const createPlayers = (scene, motions) => {
    const isLate = part => !part.move.loop && part.move.at >= scene.open;
    const isEarly = part => !part.move.loop && !isLate(part);
    const isReplaced = part =>
      motions.some(
        other =>
          isLate(other) &&
          other.node === part.node &&
          propertyOf(other.move) === propertyOf(part.move),
      );
    const choose = test => player(motions.filter(test));
    return {
      loops: choose(part => part.move.loop),
      late: choose(isLate),
      stay: choose(part => isEarly(part) && !isReplaced(part)),
      first: choose(part => isEarly(part) && isReplaced(part)),
    };
  };

  const landOn = (goal, { move, box }, scene, size) => {
    const spot = goal.getBoundingClientRect();
    const x = (spot.left + spot.width / 2 - innerWidth / 2) / size + scene.w / 2;
    const y = (spot.top + spot.height / 2 - innerHeight / 2) / size + scene.h / 2;
    const left = (x - box[0] - box[2] / 2).toFixed(1);
    const top = (y - box[1] - box[3] / 2).toFixed(1);
    const scale = (goal.offsetWidth / size / box[2]).toFixed(4);
    move.k[move.k.length - 1].transform =
      `translate(${left}px,${top}px) ${move.to} scale(${scale})`;
  };

  const mount = scene => {
    const motions = [];
    const layer = createLayer(scene);
    layer.className = 'hus-lag';
    layer.setAttribute('aria-hidden', 'true');
    const grown = Math.max(innerWidth / scene.w, innerHeight / scene.h);
    let inside = layer;
    if (Math.abs(grown - 1) > 0.002 || innerWidth !== scene.w) {
      inside = createFrame(scene, grown);
      layer.append(inside);
    }
    const build = createBuilder(scene, motions);
    for (const thing of scene.things) build(thing, inside);
    const { loops, late, stay, first } = createPlayers(scene, motions);

    const hidden = [];
    const land = timingFor => {
      for (const part of motions) {
        const goal = part.move.land && document.querySelector(part.move.land);
        if (!goal) continue;
        landOn(goal, part, scene, Math.max(1, grown));
        hidden.push(goal.animate({ opacity: [0, 0] }, timingFor(part.move)));
      }
    };
    let mark = null;
    const after = ms => {
      const mine = layer.animate([], { duration: ms });
      mark = mine;
      return Promise.race([mine.finished.catch(() => {}), wait(ms + 500)]).then(
        () => mark === mine,
      );
    };
    return {
      node: layer,
      scene,
      start: now => {
        for (const one of [loops, stay, first]) one.forward(now);
      },
      open: () => {
        land(move => ({ duration: move.at + move.run - scene.open }));
        late.forward(scene.open);
        first.clear();
        return after(scene.end - scene.open);
      },
      cover: rate => {
        const from = mark ? scene.open + mark.currentTime : scene.end;
        land(move => ({
          delay: Math.max(0, from - move.at - move.run) / rate,
          duration: 60000,
        }));
        stay.backward(from, rate);
        late.backward(from, rate);
        first.clear();
        return after((from - scene.open) / rate).then(() => {
          stay.pause();
          late.pause();
        });
      },
      hold: () => {
        stay.backward(scene.open, 1);
        first.backward(scene.open, 1);
        late.clear();
        stay.pause();
        first.pause();
      },
      rewind: (from, rate) => {
        stay.backward(from, rate);
        first.backward(from, rate);
        late.clear();
        return after(from / rate);
      },
      rush: rate => {
        for (const one of [stay, first, late]) one.rush(rate);
        if (mark) mark.updatePlaybackRate(rate);
      },
      remove: () => {
        for (const one of [stay, first, late, loops]) one.clear();
        for (const one of hidden) one.cancel();
        layer.remove();
      },
    };
  };

  const door = { mount, fits, player, keep, drop, ENTER, LEAVE, back: null };
  window.bmoDoor = door;

  const skipSlide = () => {
    addEventListener('pagereveal', event => {
      if (!event.viewTransition) return;
      event.viewTransition.ready.catch(() => {});
      event.viewTransition.skipTransition();
    });
  };

  const pageReady = scene => {
    const loaded = new Promise(resolve => {
      if (document.readyState === 'complete') resolve();
      else addEventListener('load', resolve, { once: true });
    });
    if (!scene.ready) return loaded;
    const [selector, attribute, empty] = scene.ready;
    const filled = resolve => {
      const value = document.querySelector(selector)?.getAttribute(attribute);
      if (value && value !== empty) resolve();
      else setTimeout(filled, 60, resolve);
    };
    return loaded.then(() => new Promise(filled));
  };

  const moveIn = selector => {
    const main = selector && document.querySelector(selector);
    if (!main) return;
    main.style.transformOrigin = `50% ${Math.round(innerHeight * 0.45)}px`;
    main.animate(
      { scale: ['1.12', '1'] },
      { duration: 1100, easing: 'cubic-bezier(.16,.84,.3,1)' },
    ).onfinish = () => {
      main.style.transformOrigin = '';
    };
  };

  const shieldClicks = () => {
    const shield = { until: Infinity, on: false };
    addEventListener(
      'pointerdown',
      () => {
        shield.on = performance.now() < shield.until;
      },
      true,
    );
    addEventListener(
      'click',
      event => {
        if (!shield.on || !event.isTrusted || !event.detail) return;
        event.preventDefault();
        event.stopPropagation();
      },
      true,
    );
    return shield;
  };

  const focusTitle = () => {
    const title = document.querySelector('main h1');
    if (!title) return;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  };

  const rememberOnLeave = scene => {
    let keyboard = scene.keyboard === true;
    if (keyboard) addEventListener('DOMContentLoaded', focusTitle);
    addEventListener(
      'keydown',
      event => {
        if (!/^(Shift|Control|Alt|Meta|CapsLock|Escape)$/.test(event.key)) keyboard = true;
      },
      true,
    );
    addEventListener(
      'pointerdown',
      () => {
        keyboard = false;
      },
      true,
    );
    addEventListener('pagehide', () => {
      Object.assign(scene, { keyboard, hurry: false, t: Date.now() });
      keep(LEAVE, scene);
    });
  };

  const isPlainClick = event =>
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey;

  const arrive = scene => {
    const hurried = scene.hurry === true;
    const depth = history.length;
    let layer = mount(scene);
    const now = Date.now() - scene.t0;
    let opened = false;
    let leaving = false;
    layer.start(now);
    html.append(layer.node);
    html.classList.add('fra-dor');
    skipSlide();

    const open = () => {
      if (opened) return;
      opened = true;
      shield.until = performance.now() + PEEK;
      const shown = layer.open();
      if (hurried) layer.rush(RUSH);
      moveIn(scene.moveIn);
      shown.then(whole => {
        if (!whole) return;
        layer.remove();
        html.classList.remove('fra-dor');
      });
    };
    Promise.race([pageReady(scene), wait(scene.open - now + (scene.wait || LOOK))])
      .then(() => wait(hurried ? 0 : scene.open - (Date.now() - scene.t0)))
      .then(open);

    const hurry = event => {
      if (event.type === 'keydown' && /^(Tab|Shift|Control|Alt|Meta|CapsLock)$/.test(event.key))
        return;
      if (opened) layer.rush(RUSH);
      else pageReady(scene).then(open);
    };
    const hasten = () => layer.rush(RUSH);
    addEventListener('pointerdown', hurry, { capture: true, once: true });
    addEventListener('keydown', hurry, { capture: true, once: true });
    const shield = shieldClicks();
    rememberOnLeave(scene);
    addEventListener('pageshow', event => {
      if (!event.persisted) return;
      leaving = false;
      Object.assign(shield, { until: 0, on: false });
      removeEventListener('pointerdown', hasten, true);
      if (layer.node.isConnected) layer.remove();
    });

    const goBack = () => {
      leaving = true;
      shield.until = Infinity;
      addEventListener('pointerdown', hasten, true);
      if (!layer.node.isConnected) {
        layer = mount(scene);
        layer.start(Date.now() - scene.t0);
        html.append(layer.node);
      } else if (!opened) {
        opened = true;
        history.back();
        return;
      }
      layer.cover(COVER).then(() => history.back());
    };
    document.addEventListener('click', event => {
      const link = event.target instanceof Element && event.target.closest('a[href="/"]');
      if (!link || !isPlainClick(event) || history.length !== depth || !fits(scene)) return;
      event.preventDefault();
      if (!leaving) goBack();
    });
  };

  const comeBack = scene => {
    const layer = mount(scene);
    layer.start(Date.now() - scene.t0);
    layer.hold();
    html.append(layer.node);
    html.classList.add('no-space', 'fra-hus-ud');
    html.classList.remove('velkomst');
    door.back = layer;
    skipSlide();
    setTimeout(() => {
      if (door.back !== layer) return;
      door.back = null;
      layer.remove();
      html.classList.remove('fra-hus-ud');
    }, 6000);
  };

  const entry = performance.getEntriesByType('navigation')[0];
  const entered = read(ENTER);
  const left = read(LEAVE);
  if (entered) drop(ENTER);
  if (
    entered &&
    entered.side === location.pathname &&
    Date.now() - entered.t0 < FRESH &&
    fits(entered)
  )
    arrive(entered);
  else if (left && location.pathname === '/') {
    drop(LEAVE);
    if (entry && entry.type === 'back_forward' && Date.now() - left.t < 8000 && !calm && fits(left))
      comeBack(left);
  }
}
