/**
 * A page with a field at its foot, while the keyboard is open. iOS lays the keyboard over the page and
 * shoves the page up; Chrome on Android does the same on the web. Here the page takes exactly the room
 * that is left instead, so what stands above the field stays in view.
 */
import type { RefObject } from 'preact';
import { useLayoutEffect } from 'preact/hooks';

/** Less than this is a browser bar that comes and goes, not a keyboard. */
const KEYBOARD_MIN = 120;

/** While the keyboard is open, `ref` has the class `has-keys`, and `--keys-h`, `--keys-top` say where the free room is. */
export function useKeyboardRoom(ref: RefObject<HTMLElement>): void {
  useLayoutEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!vv || !el) return;
    const fit = () => {
      const open = window.innerHeight - vv.height * vv.scale > KEYBOARD_MIN && !!document.activeElement?.matches('input, textarea');
      el.classList.toggle('has-keys', open);
      el.style.setProperty('--keys-h', `${Math.round(vv.height)}px`);
      el.style.setProperty('--keys-top', `${Math.round(vv.offsetTop)}px`);
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    el.addEventListener('focusout', fit);
    return () => {
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
      el.removeEventListener('focusout', fit);
    };
  }, []);
}
