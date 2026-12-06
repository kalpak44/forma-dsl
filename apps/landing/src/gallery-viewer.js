/** The gallery loads WebGL and the geometry kernel only when a model is opened. */
import { render, loadKernel, EvaluationContext } from 'forma-dsl';
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { Stage } from './stage.js';

/**
 * Create the one live viewport reused by the read-only inspector.
 *
 * @param {HTMLCanvasElement} canvas The bounded preview canvas.
 * @returns {Promise<object>} The viewport, with show and clear methods.
 */
export async function createViewer(canvas) {
  const stage = new Stage(canvas);
  stage.controls.autoRotate = false;
  await loadKernel({ locateFile: () => wasmUrl });
  return {
    /**
     * @param {string} source A complete document, including the selected defaults.
     * @param {() => boolean} current Whether this request still owns the inspector.
     * @returns {Promise<object>} Geometry measurements for the status line.
     */
    async show(source, current) {
      const context = await EvaluationContext.create();
      try {
        const result = await render(source, { context });
        if (current()) {
          stage.show(result.parts);
          stage.frame();
        }
        return {
          parts: result.parts.length,
          triangles: result.parts.reduce((sum, part) => sum + part.mesh.positions.length / 9, 0),
        };
      } finally {
        context.dispose();
      }
    },
    clear: () => stage.clear(),
  };
}
