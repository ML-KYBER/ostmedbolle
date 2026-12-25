(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const ENTER = 'bmo-dor';
  const LEAVE = 'bmo-hus-ud';
  const FRESH = 20000;
  const LOOK = 1500;
  const COVER = 1.25;
  const PEEK = 400;
  const html = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const wait = function (ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, Math.max(0, ms));
    });
  };
  const fits = function (scene) {
    const grown = Math.max(innerWidth / scene.w, innerHeight / scene.h);
    return grown < 1.3 && innerWidth / scene.w > 0.6 && innerHeight / scene.h > 0.6;
  };
  const read = function (key) {
    try {
      return JSON.parse(sessionStorage.getItem(key) || 'null');
    } catch (error) {
      return null;
    }
  };
  const drop = function (key) {
    try {
      sessionStorage.removeItem(key);
    } catch (error) {
      return;
    }
  };
  const keep = function (key, value) {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      drop(key);
    }
  };
  const dress = function (node, rules) {
    for (const name in rules) node.style.setProperty(name, rules[name]);
    return node;
  };
  const draw = function (part) {
    const node = document.createElementNS(NS, part[0]);
    for (const name in part[1]) node.setAttribute(name, part[1][name]);
    (part[2] || []).forEach(function (child) {
      node.append(draw(child));
    });
    return node;
  };

  const ahead = function (move) {
    return {
      delay: move.at,
      duration: move.run,
      easing: move.ease || 'linear',
      iterations: move.loop ? Infinity : 1,
      direction: move.swing ? 'alternate' : 'normal',
      fill: move.loop ? 'none' : 'both',
    };
  };
  const mirrored = function (from, rate) {
    return function (move) {
      return {
        delay: (from - move.at - move.run) / rate,
        duration: move.run / rate,
        easing: move.ease || 'linear',
        direction: 'reverse',
        fill: 'both',
      };
    };
  };
  const player = function (parts) {
    let runs = [];
    const clear = function () {
      runs.forEach(function (run) {
        run.cancel();
      });
      runs = [];
    };
    const play = function (timing, now) {
      clear();
      const start = performance.now() - now;
      runs = parts.map(function (part) {
        const run = part.node.animate(part.move.k, timing(part.move));
        run.persist();
        run.startTime = start;
        return run;
      });
    };
    return {
      forward: function (now) {
        play(ahead, now);
      },
      backward: function (from, rate) {
        play(mirrored(from, rate), 0);
      },
      pause: function () {
        runs.forEach(function (run) {
          run.pause();
        });
      },
      rush: function (rate) {
        runs.forEach(function (run) {
          if (run.playState === 'running') run.updatePlaybackRate(rate);
        });
      },
      clear: clear,
    };
  };

  const mount = function (scene) {
    const pictures = {};
    const motions = [];
    const picture = function (name) {
      if (!pictures[name]) {
        pictures[name] = draw(['svg', { viewBox: scene.art[name][0] }, scene.art[name][1]]);
      }
      return pictures[name].cloneNode(true);
    };
    const build = function (thing, parent) {
      const plain = !thing.art || thing.parts;
      const node = plain ? document.createElement('div') : picture(thing.art);
      dress(node, {
        position: 'absolute',
        display: 'block',
        left: thing.box[0] + 'px',
        top: thing.box[1] + 'px',
        width: thing.box[2] + 'px',
        height: thing.box[3] + 'px',
        'max-width': 'none',
        overflow: 'visible',
      });
      if (thing.moves) node.style.willChange = 'transform, opacity';
      dress(node, thing.css);
      if (plain && thing.art) {
        const inner = picture(thing.art);
        node.append(dress(inner, { position: 'absolute', inset: 0, overflow: 'visible' }));
      }
      (thing.moves || []).forEach(function (move) {
        motions.push({ node: node, move: move, box: thing.box });
      });
      (thing.parts || []).forEach(function (child) {
        build(child, node);
      });
      parent.append(node);
    };
    const layer = document.createElement('div');
    layer.className = 'hus-lag';
    layer.setAttribute('aria-hidden', 'true');
    dress(layer, {
      position: 'fixed',
      left: 0,
      top: 0,
      width: '100%',
      height: Math.max(innerHeight, scene.h) + 'px',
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
    const grown = Math.max(innerWidth / scene.w, innerHeight / scene.h);
    let inside = layer;
    if (Math.abs(grown - 1) > 0.002 || innerWidth !== scene.w) {
      inside = document.createElement('div');
      dress(inside, {
        position: 'absolute',
        left: (innerWidth - scene.w) / 2 + 'px',
        top: (innerHeight - scene.h) / 2 + 'px',
        width: scene.w + 'px',
        height: scene.h + 'px',
        transform: 'scale(' + Math.max(1, grown) + ')',
      });
      layer.append(inside);
    }
    scene.things.forEach(function (thing) {
      build(thing, inside);
    });

    const propOf = function (move) {
      return 'opacity' in move.k[0] ? 'opacity' : 'transform';
    };
    const isLate = function (part) {
      return !part.move.loop && part.move.at >= scene.open;
    };
    const replaced = function (part) {
      return motions.some(function (other) {
        return (
          isLate(other) && other.node === part.node && propOf(other.move) === propOf(part.move)
        );
      });
    };
    const choose = function (test) {
      return player(motions.filter(test));
    };
    const loops = choose(function (part) {
      return part.move.loop;
    });
    const late = choose(isLate);
    const stay = choose(function (part) {
      return !part.move.loop && !isLate(part) && !replaced(part);
    });
    const first = choose(function (part) {
      return !part.move.loop && !isLate(part) && replaced(part);
    });
    const hidden = [];
    const land = function (hide) {
      motions.forEach(function (part) {
        const goal = part.move.land && document.querySelector(part.move.land);
        if (!goal) return;
        const spot = goal.getBoundingClientRect();
        const size = Math.max(1, grown);
        const x = (spot.left + spot.width / 2 - innerWidth / 2) / size + scene.w / 2;
        const y = (spot.top + spot.height / 2 - innerHeight / 2) / size + scene.h / 2;
        const box = part.box;
        part.move.k[part.move.k.length - 1].transform =
          'translate(' +
          (x - box[0] - box[2] / 2).toFixed(1) +
          'px,' +
          (y - box[1] - box[3] / 2).toFixed(1) +
          'px) ' +
          part.move.to +
          ' scale(' +
          (goal.offsetWidth / size / box[2]).toFixed(4) +
          ')';
        hidden.push(goal.animate({ opacity: [0, 0] }, hide(part.move)));
      });
    };
    let mark = null;
    const after = function (ms) {
      const mine = layer.animate([], { duration: ms });
      mark = mine;
      return Promise.race([mine.finished.catch(function () {}), wait(ms + 500)]).then(function () {
        return mark === mine;
      });
    };
    return {
      node: layer,
      scene: scene,
      start: function (now) {
        loops.forward(now);
        stay.forward(now);
        first.forward(now);
      },
      open: function () {
        land(function (move) {
          return { duration: move.at + move.run - scene.open };
        });
        late.forward(scene.open);
        first.clear();
        return after(scene.end - scene.open);
      },
      cover: function (rate) {
        const from = mark ? scene.open + mark.currentTime : scene.end;
        land(function (move) {
          return { delay: Math.max(0, from - move.at - move.run) / rate, duration: 60000 };
        });
        stay.backward(from, rate);
        late.backward(from, rate);
        first.clear();
        return after((from - scene.open) / rate).then(function () {
          stay.pause();
          late.pause();
        });
      },
      hold: function () {
        stay.backward(scene.open, 1);
        first.backward(scene.open, 1);
        late.clear();
        stay.pause();
        first.pause();
      },
      rewind: function (from, rate) {
        stay.backward(from, rate);
        first.backward(from, rate);
        late.clear();
        return after(from / rate);
      },
      rush: function (rate) {
        [stay, first, late].forEach(function (one) {
          one.rush(rate);
        });
        if (mark) mark.updatePlaybackRate(rate);
      },
      remove: function () {
        [stay, first, late, loops].forEach(function (one) {
          one.clear();
        });
        hidden.forEach(function (one) {
          one.cancel();
        });
        layer.remove();
      },
    };
  };

  const door = {
    mount: mount,
    fits: fits,
    player: player,
    keep: keep,
    drop: drop,
    ENTER: ENTER,
    LEAVE: LEAVE,
    back: null,
  };
  window.bmoDoor = door;

  const skipSlide = function () {
    addEventListener('pagereveal', function (event) {
      if (!event.viewTransition) return;
      event.viewTransition.ready.catch(function () {});
      event.viewTransition.skipTransition();
    });
  };

  const pageReady = function (scene) {
    const loaded = new Promise(function (resolve) {
      if (document.readyState === 'complete') resolve();
      else addEventListener('load', resolve, { once: true });
    });
    if (!scene.ready) return loaded;
    return loaded.then(function () {
      return new Promise(function (resolve) {
        const look = function () {
          const node = document.querySelector(scene.ready[0]);
          const value = node && node.getAttribute(scene.ready[1]);
          if (value && value !== scene.ready[2]) resolve();
          else setTimeout(look, 60);
        };
        look();
      });
    });
  };

  const moveIn = function (selector) {
    const main = selector && document.querySelector(selector);
    if (!main) return;
    main.style.transformOrigin = '50% ' + Math.round(innerHeight * 0.45) + 'px';
    main.animate(
      { scale: ['1.12', '1'] },
      { duration: 1100, easing: 'cubic-bezier(.16,.84,.3,1)' },
    ).onfinish = function () {
      main.style.transformOrigin = '';
    };
  };

  const arrive = function (scene) {
    let keyboard = scene.keyboard === true;
    const hurried = scene.hurry === true;
    const depth = history.length;
    let layer = mount(scene);
    const now = Date.now() - scene.t0;
    let opened = false;
    let leaving = false;
    let sight = Infinity;
    let blind = false;
    layer.start(now);
    html.append(layer.node);
    html.classList.add('fra-dor');
    skipSlide();

    const open = function () {
      if (opened) return;
      opened = true;
      sight = performance.now() + PEEK;
      const gone = function () {
        layer.remove();
        html.classList.remove('fra-dor');
      };
      const shown = layer.open();
      if (hurried) layer.rush(2.5);
      moveIn(scene.moveIn);
      shown.then(function (whole) {
        if (whole) gone();
      });
    };
    Promise.race([pageReady(scene), wait(scene.open - now + (scene.wait || LOOK))])
      .then(function () {
        return wait(hurried ? 0 : scene.open - (Date.now() - scene.t0));
      })
      .then(open);

    const hurry = function (event) {
      if (event.type === 'keydown' && /^(Tab|Shift|Control|Alt|Meta|CapsLock)$/.test(event.key))
        return;
      if (opened) layer.rush(2.5);
      else pageReady(scene).then(open);
    };
    const hasten = function () {
      layer.rush(2.5);
    };
    addEventListener('pointerdown', hurry, { capture: true, once: true });
    addEventListener('keydown', hurry, { capture: true, once: true });
    addEventListener(
      'pointerdown',
      function () {
        blind = performance.now() < sight;
      },
      true,
    );
    addEventListener(
      'click',
      function (event) {
        if (!blind || !event.isTrusted || !event.detail) return;
        event.preventDefault();
        event.stopPropagation();
      },
      true,
    );

    if (keyboard)
      addEventListener('DOMContentLoaded', function () {
        const title = document.querySelector('main h1');
        if (!title) return;
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      });
    addEventListener(
      'keydown',
      function (event) {
        if (!/^(Shift|Control|Alt|Meta|CapsLock|Escape)$/.test(event.key)) keyboard = true;
      },
      true,
    );
    addEventListener(
      'pointerdown',
      function () {
        keyboard = false;
      },
      true,
    );
    addEventListener('pagehide', function () {
      scene.keyboard = keyboard;
      scene.hurry = false;
      scene.t = Date.now();
      keep(LEAVE, scene);
    });
    addEventListener('pageshow', function (event) {
      if (!event.persisted) return;
      leaving = blind = false;
      sight = 0;
      removeEventListener('pointerdown', hasten, true);
      if (layer.node.isConnected) layer.remove();
    });
    document.addEventListener('click', function (event) {
      const link = event.target instanceof Element ? event.target.closest('a[href="/"]') : null;
      if (
        !link ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        history.length !== depth ||
        !fits(scene)
      )
        return;
      event.preventDefault();
      if (leaving) return;
      leaving = true;
      sight = Infinity;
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
      layer.cover(COVER).then(function () {
        history.back();
      });
    });
  };

  const comeBack = function (scene) {
    const layer = mount(scene);
    layer.start(Date.now() - scene.t0);
    layer.hold();
    html.append(layer.node);
    html.classList.add('no-space', 'fra-hus-ud');
    html.classList.remove('velkomst');
    door.back = layer;
    skipSlide();
    setTimeout(function () {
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
})();
