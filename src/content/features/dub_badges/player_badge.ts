/**
 * @fileoverview Marks the play page as dubbed or not. The release menu lists
 * each release's audio, so nothing is requested.
 */

import {hasEnglishAudio, readReleases} from '../../../shared/site/play_page.js';
import {PLAY_SELECTORS} from '../../../shared/site/selectors.js';
import {showPill} from '../../ui/pill.js';
import {headingBadge} from './badge_element.js';

export function addPlayerBadge(): void {
  const heading = document.querySelector(PLAY_SELECTORS.heading);
  const releases = readReleases(document);
  if (!heading || !releases.length) return;
  if (heading.querySelector('.ape-dub-inline, .ape-sub-inline')) return;
  const dubbed = hasEnglishAudio(releases);
  heading.append(headingBadge(dubbed));
  showPill({
    icon: dubbed ? 'check' : 'dot',
    text: dubbed ? 'Dub available' : 'Sub only',
    autohideMs: 4000,
  });
}
