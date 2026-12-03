/**
 * A telefonos navigáció választása: alsó navsáv vagy navkarika.
 * A megjelenést a CSS kapcsolja a body data-phone-nav értéke alapján
 * (06-navigacio-modalok.css); 720px fölött nincs hatása.
 */
import { prefs } from '../shared/prefs.js';

/** 'bar' | 'ring' — ismeretlen mentett értéknél is a navsáv. */
export const getPhoneNav = () => (prefs.get('phoneNav') === 'ring' ? 'ring' : 'bar');

export function applyPhoneNav() {
  document.body.dataset.phoneNav = getPhoneNav();
}

export function setPhoneNav(mode) {
  prefs.set('phoneNav', mode);
  applyPhoneNav();
}
