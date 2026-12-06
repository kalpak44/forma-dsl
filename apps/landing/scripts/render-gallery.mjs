/** Rebuild the gallery's real geometry previews, downloadable sources, and editor links. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { render, encodeShare, EvaluationContext } from 'forma-dsl';
import { renderPreview } from '../../../packages/forma-dsl-mcp/src/preview.js';
import { CATALOGUE } from './gallery-catalogue.mjs';

const output = new URL('../public/gallery/', import.meta.url);
await mkdir(output, { recursive: true });
const entries = [];
for (const item of CATALOGUE) {
  const source = await readFile(new URL(`../../../examples/${item.id}.forma`, import.meta.url), 'utf8');
  const context = await EvaluationContext.create();
  try {
    const result = await render(source, { context });
    if (!result.parts.length) throw new Error(`${item.id} has no parts`);
    const parts = result.parts.map((part) => ({ ...part.mesh, color: part.color, opacity: part.opacity }));
    const { png } = renderPreview(parts, { size: 900 });
    await writeFile(new URL(`${item.id}.png`, output), png);
    await writeFile(new URL(`${item.id}.forma`, output), source);
    const triangles = parts.reduce((sum, part) => sum + part.positions.length / 9, 0);
    entries.push({ ...item, source, share: await encodeShare({ source }), parts: parts.length, triangles });
    console.log(`${item.id}: ${parts.length} parts, ${triangles} triangles`);
  } finally {
    context.dispose();
  }
}
await writeFile(new URL('../src/gallery-data.json', import.meta.url), `${JSON.stringify(entries, null, 2)}\n`);
