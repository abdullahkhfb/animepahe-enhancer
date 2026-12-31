/**
 * @fileoverview The "Next Episode" button shown as an episode ends.
 */

import {SkipButton} from './skip_button.js';

const LAST_SECONDS = 30;

export function offerNextEpisode(
  video: HTMLVideoElement,
  onClick: () => void,
): {setAvailable: (next: boolean) => void} {
  let isAvailable = false;
  let button: SkipButton | undefined;
  const update = () => {
    const {currentTime, duration, ended} = video;
    const isNearEnd =
      ended || (duration > 0 && duration - currentTime <= LAST_SECONDS);
    if (!isAvailable || !isNearEnd) {
      button?.hide();
      return;
    }
    button ??= new SkipButton(onClick, 'ape-next-button');
    if (!button.isVisible) button.show('Next Episode', 0);
  };
  video.addEventListener('timeupdate', update);
  video.addEventListener('ended', update);
  return {
    setAvailable: next => {
      isAvailable = next;
      update();
    },
  };
}
