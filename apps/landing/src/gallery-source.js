/** Read-only gallery documents with chosen values written into their scalar defaults. */
import { Program, tokenize } from 'forma-dsl';

/**
 * Keep the original declarations and metadata while updating the gallery's literal defaults.
 *
 * @param {string} source A curated gallery document.
 * @param {Record<string, string | number>} values Chosen parameter values.
 * @returns {string} A document that reproduces the selected model without external overrides.
 */
export function sourceWithParameters(source, values) {
  const program = Program.parse(source);
  const tokens = tokenize(source);
  const edits = [];
  for (const [name, value] of Object.entries(values)) {
    const declaration = program.params.get(name);
    const attribute = declaration?.attributes.find((item) => item.name === 'default');
    if (!attribute || attribute.value.kind !== 'literal') continue;
    const index = tokens.findIndex((token) => token.loc.offset === attribute.loc.offset);
    const start = tokens[index + 2].loc.offset;
    const next = tokens[index + 3].loc.offset;
    const end = start + source.slice(start, next).trimEnd().length;
    edits.push({ start, end, value: JSON.stringify(value) });
  }
  for (const edit of edits.toSorted((a, b) => b.start - a.start)) {
    source = source.slice(0, edit.start) + edit.value + source.slice(edit.end);
  }
  return source;
}
