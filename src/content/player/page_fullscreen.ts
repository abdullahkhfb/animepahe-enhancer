/**
 * @fileoverview Hands the player's full screen controls to the play page. Full
 * screen owned by the frame ends when the next episode replaces the frame.
 */

const CONTROL_SELECTOR = '[data-plyr="fullscreen"]';
const VIDEO_SELECTOR = '.plyr__video-wrapper';

function isFullscreenInput(event: Event): boolean {
  const target = event.target instanceof Element ? event.target : null;
  if (event.type === 'click') return !!target?.closest(CONTROL_SELECTOR);
  if (event.type === 'dblclick') return !!target?.closest(VIDEO_SELECTOR);
  const {key, ctrlKey, metaKey, altKey, repeat} = event as KeyboardEvent;
  return (
    key.toLowerCase() === 'f' && !ctrlKey && !metaKey && !altKey && !repeat
  );
}

export function redirectFullscreen(
  toggle: () => void,
  enabled: boolean,
): {setEnabled: (next: boolean) => void} {
  let isEnabled = enabled;
  const handle = (event: Event) => {
    if (!isEnabled || !isFullscreenInput(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    toggle();
  };
  // On the window, while capturing, to run before the player's handlers.
  for (const type of ['click', 'dblclick', 'keydown']) {
    window.addEventListener(type, handle, true);
  }
  return {setEnabled: next => (isEnabled = next)};
}
