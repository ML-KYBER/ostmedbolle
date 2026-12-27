export const findParts = section => {
  const strip = section.querySelector('.gade-strip');
  const list = strip.querySelector('.univers-kort');
  const links = [...list.querySelectorAll('.uk')];
  const abyss = list.querySelector('.afgrund');
  return {
    section,
    strip,
    list,
    links,
    houses: links.map(stop => (stop.classList.contains('hus') ? stop.parentElement : stop)),
    rooms: links.filter(stop => stop.matches('.sol-port, .sal')),
    people: [...list.querySelectorAll('li > .npc')],
    friend: list.querySelector('.park-ven'),
    shadowland: list.querySelector('.skygge'),
    abyss,
    sign: abyss.querySelector('.flugt-skilt'),
    barrier: section.querySelector('.gade-sperre'),
    walker: section.querySelector('.bollenaut'),
    prev: section.querySelector('.gade-pil.venstre'),
    next: section.querySelector('.gade-pil.hoejre'),
    skyline: section.querySelector('.gade-skyline'),
    backRow: section.querySelector('.gade-bagby'),
    front: section.querySelector('.gade-forgrund'),
    snow: section.querySelector('.gade-snefald'),
    dusk: section.querySelector('.skumring'),
    capsule: document.querySelector('footer .mini'),
    motto: document.querySelector('footer .motto'),
  };
};
