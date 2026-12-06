/** Colorful, pre-rendered cards and a parameter-driven, read-only model inspector. */
import { describeParameters, encodeShare } from 'forma-dsl';
import models from './gallery-data.json' with { type: 'json' };
import { segments, paint } from './highlight.js';
import { sourceWithParameters } from './gallery-source.js';

/**
 * Wire a gallery grid and its read-only inspector.
 *
 * @param {HTMLElement | null} root The page's gallery section.
 * @param {() => Promise<object>} loadViewer The lazy WebGL module, replaceable in DOM tests.
 * @returns {void}
 */
export function initGallery(root, loadViewer = () => import('./gallery-viewer.js')) {
  if (!root) return;
  const grid = root.querySelector('[data-gallery-grid]');
  const dialog = document.querySelector('#gallery-inspector');
  if (!grid || !dialog) return;
  const $ = (selector) => dialog.querySelector(selector);
  const code = $('[data-model-source]');
  const canvas = $('[data-model-canvas]');
  const fallback = $('[data-model-image]');
  const controls = $('[data-model-controls]');
  const status = $('[data-model-status]');
  const copy = $('[data-copy-model]');
  let selected = null;
  let values = {};
  let source = '';
  let revision = 0;
  let timer;
  let viewerPromise;
  let viewer;
  let shareRevision = 0;
  const asset = (id, extension) => new URL(`gallery/${id}.${extension}`, document.baseURI).href;

  const renderModel = async () => {
    const request = ++revision;
    status.textContent = 'Building your model…';
    try {
      viewerPromise ??= loadViewer().then((module) => module.createViewer(canvas));
      viewer = await viewerPromise;
      if (request !== revision || !dialog.open) return;
      const result = await viewer.show(source, () => request === revision && dialog.open);
      if (request !== revision || !dialog.open) return;
      canvas.hidden = false;
      fallback.hidden = true;
      status.textContent = `${result.parts} parts · ${result.triangles.toLocaleString()} triangles · drag to rotate`;
    } catch (error) {
      if (request !== revision || !dialog.open) return;
      status.textContent = `Live preview unavailable: ${error.message}. The original render is shown.`;
      canvas.hidden = true;
      fallback.hidden = false;
    }
  };

  const updateSource = () => {
    source = sourceWithParameters(selected.source, values);
    paint(code, segments(source), source.length);
    copy.textContent = 'Copy source';
    const request = ++shareRevision;
    const editor = $('[data-model-editor]');
    editor.removeAttribute('href');
    encodeShare({ source }).then((payload) => {
      if (request !== shareRevision) return;
      const url = new URL('editor/', document.baseURI);
      url.hash = payload;
      editor.href = url.href;
    }).catch(() => { editor.textContent = 'Editor link unavailable'; });
    clearTimeout(timer);
    ++revision;
    timer = setTimeout(renderModel, 160);
  };

  const buildControls = () => {
    controls.replaceChildren();
    for (const parameter of describeParameters(selected.source)) {
      const numeric = ['number', 'angle'].includes(parameter.type);
      const color = typeof parameter.default === 'string' && /^#[\da-f]{6}$/i.test(parameter.default);
      if (!numeric && !color) continue;
      values[parameter.name] = parameter.default;
      const label = document.createElement('label');
      label.className = `model-control${color ? ' model-control-color' : ''}`;
      const name = document.createElement('span');
      name.textContent = parameter.name.replaceAll('_', ' ');
      const output = document.createElement('output');
      output.textContent = String(parameter.default);
      const input = document.createElement('input');
      input.setAttribute('aria-label', name.textContent);
      input.type = numeric ? 'range' : 'color';
      input.value = String(parameter.default);
      if (numeric) {
        input.min = String(parameter.min ?? 1);
        input.max = String(parameter.max ?? 200);
        input.step = String(parameter.step ?? 1);
        // Assign again after the browser has the declared bounds.
        input.value = String(parameter.default);
      }
      label.title = parameter.description ?? name.textContent;
      input.addEventListener('input', () => {
        values[parameter.name] = numeric ? Number(input.value) : input.value;
        output.textContent = input.value;
        updateSource();
      });
      label.append(name, output, input);
      controls.append(label);
    }
  };

  const open = (model) => {
    selected = model;
    values = {};
    $('[data-model-title]').textContent = model.title;
    $('[data-model-description]').textContent = model.description;
    fallback.src = asset(model.id, 'png');
    fallback.alt = model.title;
    fallback.hidden = false;
    canvas.hidden = true;
    $('[data-model-editor]').textContent = 'Open in editor ↗';
    buildControls();
    dialog.showModal();
    updateSource();
  };

  const limit = Number(root.dataset.limit ?? models.length);
  for (const model of models.slice(0, limit)) {
    const card = document.createElement('article');
    card.className = 'gallery-card';
    card.dataset.category = model.category;
    card.style.setProperty('--swatch', model.color);
    card.innerHTML = `<button class="gallery-art" type="button">
      <img width="900" height="900" loading="lazy" decoding="async">
      <span class="gallery-open">Explore model <span aria-hidden="true">↗</span></span>
      </button><div class="gallery-card-body"><span class="gallery-category"></span>
      <h3></h3><p></p><span class="gallery-card-meta"></span></div>`;
    const image = card.querySelector('img');
    image.src = asset(model.id, 'png');
    image.alt = `Rendered ${model.title.toLowerCase()}`;
    card.querySelector('button').setAttribute('aria-label', `Explore ${model.title}`);
    card.querySelector('button').addEventListener('click', () => open(model));
    card.querySelector('.gallery-category').textContent = model.category;
    card.querySelector('h3').textContent = model.title;
    card.querySelector('p').textContent = model.description;
    const partLabel = model.parts === 1 ? 'colored part' : 'colored parts';
    card.querySelector('.gallery-card-meta').textContent = `${model.parts} ${partLabel} · editable parameters`;
    grid.append(card);
  }

  for (const filter of root.querySelectorAll('[data-gallery-filter]')) {
    filter.addEventListener('click', () => {
      for (const button of root.querySelectorAll('[data-gallery-filter]')) {
        button.setAttribute('aria-pressed', String(button === filter));
      }
      for (const card of grid.children) {
        card.hidden = filter.dataset.galleryFilter !== 'All' && card.dataset.category !== filter.dataset.galleryFilter;
      }
    });
  }
  $('[data-close-model]').addEventListener('click', () => dialog.close());
  $('[data-reset-model]').addEventListener('click', () => { values = {}; buildControls(); updateSource(); });
  dialog.addEventListener('close', () => {
    ++revision;
    clearTimeout(timer);
    viewer?.clear();
  });
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(source);
      copy.textContent = 'Copied!';
    } catch {
      const selection = getSelection();
      const range = document.createRange();
      range.selectNodeContents(code);
      selection?.removeAllRanges();
      selection?.addRange(range);
      copy.textContent = 'Select and copy';
    }
  });
}
