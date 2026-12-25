import { setupStreet } from '../street/street.js';
import { setupGround } from '../street/ground.js';

export function setupUnivers() {
  const section = document.querySelector('.gade');
  if (!section) return;
  setupGround(section);
  setupStreet(section);
}
