// Names that runtimes probe on any object (promise checks, JSON, chai and Cypress inspection) must not throw.
const PROBES = new Set(['then', 'toJSON', 'constructor', 'asymmetricMatch', '$$typeof', 'nodeType', 'inspect', '__esModule', 'default']);

/**
 * Wraps the active flat map (l10n or colours) so that reading a key it does not declare throws.
 * `checkJs` is off, so the generated types only help the editor; this makes a typo or a removed key fail the test
 * that reads it, instead of asserting against `undefined`.
 * @param {Record<string, string>} map  the active flat map
 * @param {string} label                name used in the error, e.g. 'l10n'
 */
export function strictMap(map, label) {
  return new Proxy(Object.freeze({ ...map }), {
    get(target, key) {
      // Own keys only: `key in target` would also accept inherited names such as `toString`.
      if (typeof key === 'symbol' || PROBES.has(key) || Object.hasOwn(target, key)) return target[key];
      throw new Error(`${label}: unknown key "${key}". Add it with the ${label} CLI or fix the reference.`);
    },
  });
}
