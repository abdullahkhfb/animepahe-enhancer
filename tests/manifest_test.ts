/**
 * @fileoverview Guards the parts of the manifests that existing users depend
 * on. A new permission disables the extension until the user approves it, and
 * a new add-on ID loses their saved data.
 */

import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

/** The manifest fields these tests read. */
interface Manifest {
  permissions: string[];
  host_permissions: string[];
  background: {scripts?: string[]; service_worker?: string};
  browser_specific_settings: {gecko: {id: string}};
}

function readManifest(path: string): Manifest {
  const text = readFileSync(new URL(path, import.meta.url), 'utf8');
  return JSON.parse(text) as Manifest;
}

const firefox = readManifest('../manifests/manifest.firefox.json');
const chromium = readManifest('../manifests/manifest.chromium.json');

const HOSTS = [
  '*://*.animepahe.pw/*',
  '*://*.animepahe.org/*',
  '*://*.animepahe.com/*',
  '*://*.kwik.cx/*',
  '*://*.pahe.win/*',
  'https://graphql.anilist.co/*',
  'https://relations.yuna.moe/*',
  'https://raw.githubusercontent.com/Ellivers/open-anime-timestamps/*',
];

describe('manifests', () => {
  it('ask for no more than the released extension', () => {
    for (const manifest of [firefox, chromium]) {
      expect(manifest.permissions).toEqual(['storage']);
      expect(manifest.host_permissions).toEqual(HOSTS);
    }
  });

  it('keep the Firefox add-on ID', () => {
    expect(firefox.browser_specific_settings.gecko.id).toBe(
      'animepahe-enhancer@abdullahkhfb.github.io',
    );
  });

  it('differ only in how the background script is declared', () => {
    const {background: firefoxBackground, ...firefoxRest} = firefox;
    const {background: chromiumBackground, ...chromiumRest} = chromium;
    expect(firefoxRest).toEqual(chromiumRest);
    expect(firefoxBackground).toEqual({scripts: ['background.js']});
    expect(chromiumBackground).toEqual({service_worker: 'background.js'});
  });
});
