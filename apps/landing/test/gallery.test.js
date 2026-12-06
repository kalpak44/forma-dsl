import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeParameters, render, EvaluationContext, decodeShare } from 'forma-dsl';
import models from '../src/gallery-data.json' with { type: 'json' };
import { sourceWithParameters } from '../src/gallery-source.js';
import { initGallery } from '../src/gallery.js';
import { createPage } from './dom.js';

const html = readFileSync(new URL('../gallery.html', import.meta.url), 'utf8');

/**
 * @param {Function} [loadViewer] An alternative loader for failure cases.
 * @returns {object} A gallery with a native-dialog stand-in and a measurable viewport seam.
 */
function gallery(loadViewer) {
  const page = createPage(html);
  const dialog = page.document.querySelector('dialog');
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
  const shown = [];
  const copied = [];
  let cleared = 0;
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text) => { copied.push(text); } },
  });
  initGallery(page.document.querySelector('[data-gallery]'), loadViewer ?? (async () => ({
    createViewer: async () => ({
      show: async (source, current) => {
        if (current()) shown.push(source);
        return { parts: 3, triangles: 120 };
      },
      clear: () => { cleared++; },
    }),
  })));
  return { ...page, dialog, shown, copied, cleared: () => cleared };
}

test('all gallery previews and editor links correspond to the real example sources', async () => {
  for (const model of models) {
    const source = readFileSync(new URL(`../../../examples/${model.id}.forma`, import.meta.url), 'utf8');
    assert.equal(model.source, source, model.id);
    assert.equal((await decodeShare(model.share)).source, source);
    const png = readFileSync(new URL(`../public/gallery/${model.id}.png`, import.meta.url));
    assert.equal(png.readUInt32BE(16), 900);
    assert.equal(png.readUInt32BE(20), 900);
    const context = await EvaluationContext.create();
    try {
      const result = await render(source, { context });
      assert.equal(result.parts.length, model.parts);
      const triangles = result.parts.reduce((sum, part) => sum + part.mesh.positions.length / 9, 0);
      assert.equal(triangles, model.triangles);
      assert.ok(result.parts.every((part) => part.concrete.volume() > 0));
    } finally { context.dispose(); }
  }
});

test('each numeric slider endpoint produces nonempty geometry and copied defaults preserve its metadata', async () => {
  for (const model of models) {
    for (const parameter of describeParameters(model.source)) {
      if (!['number', 'angle'].includes(parameter.type)) continue;
      for (const value of [parameter.min, parameter.max]) {
        const source = sourceWithParameters(model.source, { [parameter.name]: value });
        const updated = describeParameters(source).find((item) => item.name === parameter.name);
        assert.equal(updated.default, value);
        assert.equal(updated.min, parameter.min);
        assert.equal(updated.max, parameter.max);
        const context = await EvaluationContext.create();
        try {
          const result = await render(source, { context });
          assert.ok(result.parts.length > 0, `${model.id}: ${parameter.name}=${value}`);
          assert.ok(result.parts.every((part) => part.concrete.volume() > 0));
        } finally { context.dispose(); }
      }
    }
  }
});

test('all rocket fin and window combinations keep the requested counts without a size control', async () => {
  const rocket = models.find((model) => model.id === 'pocket-rocket');
  assert.equal(describeParameters(rocket.source).some((parameter) => parameter.name === 'height'), false);
  for (const fins of [3, 4, 5]) {
    for (const windows of [1, 2, 3]) {
      const source = sourceWithParameters(rocket.source, { fins, windows });
      const context = await EvaluationContext.create();
      try {
        const result = await render(source, { context });
        assert.equal(result.parts.filter((part) => part.name.startsWith('fin_')).length, fins);
        assert.equal(result.parts.filter((part) => /^window_\d+$/.test(part.name)).length, windows);
        assert.equal(result.parts.filter((part) => part.name.startsWith('window_rim_')).length, windows);
      } finally { context.dispose(); }
    }
  }
});

test('filtering changes the visible collection and model source stays read-only', () => {
  const page = gallery();
  const cards = [...page.document.querySelectorAll('.gallery-card')];
  assert.equal(cards.length, 6);
  page.document.querySelector('[data-gallery-filter="Objects"]').click();
  assert.equal(cards.filter((card) => !card.hidden).length, 3);
  assert.ok(cards.filter((card) => !card.hidden).every((card) => card.dataset.category === 'Objects'));
  page.document.querySelector('[data-gallery-filter="All"]').click();
  assert.equal(cards.filter((card) => !card.hidden).length, 6);
  cards[0].querySelector('button').click();
  assert.equal(page.dialog.open, true);
  const code = page.document.querySelector('[data-model-source]');
  assert.equal(code.closest('pre').hasAttribute('contenteditable'), false);
  assert.ok(code.textContent.includes('param body_color'));
  page.dialog.close();
});

test('copying includes selected colors and dimensions; reset restores the original defaults', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = gallery();
  page.document.querySelector('.gallery-art').click();
  const color = page.document.querySelector('input[aria-label="body color"]');
  assert.equal(color.value, '#c0392b');
  color.value = '#4488cc';
  color.dispatchEvent(new Event('input'));
  const length = page.document.querySelector('input[aria-label="length"]');
  length.value = '150';
  length.dispatchEvent(new Event('input'));
  page.document.querySelector('[data-copy-model]').click();
  await Promise.resolve();
  const defaults = describeParameters(page.copied[0]);
  assert.equal(defaults.find((p) => p.name === 'body_color').default, '#4488cc');
  assert.equal(defaults.find((p) => p.name === 'length').default, 150);
  t.mock.timers.tick(160);
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.equal(page.shown.length, 1);
  assert.equal(page.shown[0], page.copied[0]);
  page.document.querySelector('[data-reset-model]').click();
  page.document.querySelector('[data-copy-model]').click();
  await Promise.resolve();
  assert.equal(describeParameters(page.copied[1]).find((p) => p.name === 'length').default, 120);
  page.dialog.close();
  assert.equal(page.cleared(), 1);
});

test('closing an inspector cancels a pending render', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = gallery();
  page.document.querySelector('.gallery-art').click();
  page.dialog.close();
  t.mock.timers.tick(1000);
  await Promise.resolve();
  assert.equal(page.shown.length, 0);
});

test('a missing GPU leaves the rendered image, controls, and source copy usable', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = gallery(async () => { throw new Error('WebGL unavailable'); });
  page.document.querySelector('.gallery-art').click();
  t.mock.timers.tick(160);
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.equal(page.document.querySelector('[data-model-image]').hidden, false);
  assert.equal(page.document.querySelector('[data-model-canvas]').hidden, true);
  assert.match(page.document.querySelector('[data-model-status]').textContent, /original render is shown/);
  page.document.querySelector('[data-copy-model]').click();
  await Promise.resolve();
  assert.ok(page.copied[0].includes('model'));
  page.dialog.close();
});
