/**
 * The landing page's entry point: the shell and the live demo.
 *
 * The shell and demo are independent. A browser that cannot give us WebGL still gets a page
 * that reads, and a demo that fails to load a kernel still leaves the source on screen.
 */

import './styles.css';
import './gallery.css';
import { initGallery } from './gallery.js';

import { initSite } from './site.js';
import { Demo } from './demo.js';
import { QUICKSTART_CODE, QUICKSTART_INSTALL } from './quickstart.js';
import { MCP_SETUP, MCP_SESSION } from './mcp.js';
import { Console, CLI_SESSION } from './console.js';
import { segments, paint } from './highlight.js';

initSite();
initGallery(document.querySelector('[data-gallery]'));

/**
 * @param {string} id An element id.
 * @returns {HTMLElement | null} The element, if the page has one.
 */
const $ = (id) => document.getElementById(id);

// Every static snippet is highlighted with the same classifier the demo types through, so
// no code block on the page can drift apart from the others in colour.
for (const [id, snippet] of [
  ['quickstart-install', QUICKSTART_INSTALL],
  ['quickstart', QUICKSTART_CODE],
  ['mcp-setup', MCP_SETUP],
]) {
  const block = $(id)?.querySelector('code');
  if (block) paint(block, segments(snippet), snippet.length);
}

// Transcripts, not processes: they type what `forma` and the server really print, and the
// tests hold the numbers and the diagnostics they claim to what the library actually gives
// back. Each waits to be scrolled to, so neither competes with the headline.
for (const [id, session, prompt] of [
  ['tty', CLI_SESSION, 'shell'],
  ['tty-mcp', MCP_SESSION, 'chat'],
]) {
  const root = $(id);
  if (root) new Console(root, session, prompt).start();
}

const root = $('demo');
const code = $('source')?.querySelector('code');
const stage = /** @type {HTMLCanvasElement | null} */ ($('stage'));
const tabs = $('tabs');
const status = $('status');
const params = $('params');
const tris = $('tris');
const ms = $('ms');
const replay = $('replay');

if (root && code && stage && tabs && status && params && tris && ms && replay) {
  new Demo({ root, tabs, code, canvas: stage, status, params, tris, ms, replay }).start();
}
