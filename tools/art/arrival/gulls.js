import gulls from '../sea/gulls.js';

const HERE = ['maage-sid', 'maage-flyv-1', 'maage-flyv-2'];

/** The gulls of Bollehavet, so the first picture does not fetch the whole sheet they live in. */
export default gulls.filter(([id]) => HERE.includes(id));
