import './js/core/dom.js';
import { startSignIn } from './js/keys/sign-in.js';
import { setupSecurityPopup } from './js/security/security-popup.js';

const ready = () => document.body.setAttribute('data-klar', '');
setTimeout(ready, 2500);
setupSecurityPopup();
Promise.resolve(startSignIn()).finally(ready);
