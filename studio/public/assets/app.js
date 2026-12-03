import './js/dom.js';
import { startSignIn } from './js/sign-in.js';

const ready = () => document.body.setAttribute('data-klar', '');
setTimeout(ready, 2500);
Promise.resolve(startSignIn()).finally(ready);
