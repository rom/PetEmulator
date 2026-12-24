// The language switch: one flag per language in the top right corner
// (css/flags.css), English first, then Swedish.

let box = null;

/**
 * Adds the flags.
 *   names     { code: name } in the order shown
 *   draw      (code) => SVG markup or element
 *   current   () => code of the language in use
 *   onChange  (fn) => calls fn after every change of language
 *   pick      (code) => stores the player's choice and applies it
 */
export function mountFlags({ names, draw, current, onChange, pick }) {
  box = document.createElement('div');
  box.id = 'lang-flags';
  box.hidden = true;
  box.setAttribute('role', 'radiogroup');
  box.setAttribute('aria-label', 'Language · Språk');
  for (const [code, name] of Object.entries(names)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.lang = code;
    b.title = name;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', name);
    const art = draw(code);
    // Own ids for clip paths: the same drawing can be in the settings too.
    if (typeof art === 'string') b.innerHTML = art.replace(/(\bid="|url\(#)/g, '$1lf-');
    else b.append(art);
    const svg = b.querySelector('svg');
    svg?.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    svg?.setAttribute('aria-hidden', 'true');
    b.addEventListener('click', () => pick(code));
    box.append(b);
  }
  // The game must not see these presses, and a mouse press must not take the
  // focus from where the game needs it.
  for (const type of ['pointerdown', 'mousedown', 'touchstart', 'click', 'dblclick', 'keydown', 'keyup']) {
    box.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === 'mousedown') e.preventDefault();
    }, { passive: type === 'touchstart' });
  }
  const mark = () => {
    for (const b of box.children) b.setAttribute('aria-checked', String(b.lang === current()));
  };
  onChange(mark);
  mark();
  document.body.append(box);
}

/** Shows the flags on menus and hides them during play and films. */
export function showFlags(on) {
  if (box) box.hidden = !on;
}
