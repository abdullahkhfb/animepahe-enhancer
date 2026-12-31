/**
 * @fileoverview The play page's side of moving to the next episode: it answers
 * the player's button and owns full screen, so that survives the change.
 */

import {PLAYER_MESSAGES} from '../../shared/messages.js';
import {readAdjacentEpisodes} from '../../shared/site/play_page.js';
import {loadEpisode} from '../features/binge_watch/episode_loader.js';
import {readPlayerMessage, sendToPlayers} from './player_frames.js';
import {isWatchFrame} from './watch_mode.js';

async function toggleFullscreen(): Promise<void> {
  const player = document.querySelector('.theatre .player');
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await player?.requestFullscreen();
  } catch (error) {
    // The player's own button takes over again from the next press.
    console.warn('[animepahe-enhancer] Full screen refused:', error);
    sendToPlayers({type: PLAYER_MESSAGES.fullscreenDenied});
  }
}

export function setUpNextEpisode(): () => void {
  const listeners = new AbortController();
  const {signal} = listeners;
  let isLoading = false;

  const playNext = async () => {
    const {next} = readAdjacentEpisodes(document);
    if (!next || isLoading) return;
    isLoading = true;
    const url = new URL(next, location.href);
    try {
      await loadEpisode(url);
    } catch (error) {
      console.warn('[animepahe-enhancer] Next episode:', error);
      location.assign(url);
    }
    isLoading = false;
  };

  const offer = () => {
    const hasNext = !!readAdjacentEpisodes(document).next;
    sendToPlayers({type: PLAYER_MESSAGES.nextAvailable, hasNext});
  };
  // A player already loaded announced itself before this was listening.
  offer();

  window.addEventListener(
    'message',
    event => {
      const message = readPlayerMessage(event);
      if (message?.type === PLAYER_MESSAGES.playerReady) {
        offer();
      } else if (message?.type === PLAYER_MESSAGES.playNext) {
        void playNext();
      } else if (
        message?.type === PLAYER_MESSAGES.toggleFullscreen &&
        // In the viewer, full screen belongs to the page around this one.
        !isWatchFrame()
      ) {
        void toggleFullscreen();
      }
    },
    {signal},
  );
  // The address no longer matches the page after going back.
  window.addEventListener('popstate', () => location.reload(), {signal});
  return () => listeners.abort();
}
