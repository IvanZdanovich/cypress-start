/**
 * Spec rules apply only to Cypress spec files. Other files may call `describe`, `it`, or `test` too, such as
 * `node:test` suites in `bin/__tests__/`, and their titles are not requirements.
 */
const SPEC_FILE = /[\\/]cypress[\\/](integration|e2e)[\\/].*\.spec\.js$/;

function isSpecFile(filename) {
  return SPEC_FILE.test(filename || '');
}

module.exports = { isSpecFile };
