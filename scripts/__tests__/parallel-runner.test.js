const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const { readCostModel, countTests, weighSpec, balanceIntoChunks, describeChunk, classifyFilesIntoDomains, DEFAULT_SECONDS_PER_TEST, DEFAULT_SPEC_OVERHEAD_SECONDS } = require('../parallel-cypress-runner');

describe('countTests', () => {
  test('counts it and specify blocks across nested suites', () => {
    const source = `
      describe('A', () => {
        it('one', () => {});
        context('B', () => {
          specify('two', () => {});
          it.only('three', { req: {} }, () => {});
        });
      });`;
    assert.equal(countTests(source), 3);
  });

  test('leaves out skipped tests and everything inside skipped suites', () => {
    const source = `
      describe('A', () => {
        it('runs', () => {});
        it.skip('skipped', () => {});
        xit('skipped too', () => {});
        context.skip('skipped suite', () => { it('a', () => {}); it('b', () => {}); });
        xdescribe('skipped suite', () => { it('c', () => {}); });
      });`;
    assert.equal(countTests(source), 1);
  });

  test('ignores it in comments and strings', () => {
    const source = `
      // it('commented out', () => {});
      describe('A', () => {
        const note = "it('not a test')";
        it('real', () => {});
      });`;
    assert.equal(countTests(source), 1);
  });

  test('falls back to a line regex when the source does not parse', () => {
    const source = `describe('A', () => {\n  it('one', () => {});\n  it('two', () => {\n`;
    assert.equal(countTests(source), 2);
  });
});

describe('readCostModel', () => {
  test('uses the defaults when nothing is set', () => {
    const model = readCostModel({});
    assert.equal(model.specOverhead, DEFAULT_SPEC_OVERHEAD_SECONDS);
    assert.deepEqual(model.secondsPerTest, DEFAULT_SECONDS_PER_TEST);
    assert.deepEqual(model.warnings, []);
  });

  test('applies valid overrides and keeps the other defaults', () => {
    const model = readCostModel({ SPEC_OVERHEAD_SECONDS: '5', SECONDS_PER_TEST: '{"e2eUi":1.5}' });
    assert.equal(model.specOverhead, 5);
    assert.equal(model.secondsPerTest.e2eUi, 1.5);
    assert.equal(model.secondsPerTest.integrationUi, DEFAULT_SECONDS_PER_TEST.integrationUi);
  });

  test('warns on bad values and falls back to defaults', () => {
    const model = readCostModel({ SPEC_OVERHEAD_SECONDS: 'fast', SECONDS_PER_TEST: '{"e2eUi":-1,"unit":2}' });
    assert.equal(model.specOverhead, DEFAULT_SPEC_OVERHEAD_SECONDS);
    assert.deepEqual(model.secondsPerTest, DEFAULT_SECONDS_PER_TEST);
    assert.equal(model.warnings.length, 3);
  });

  test('warns on invalid JSON', () => {
    const model = readCostModel({ SECONDS_PER_TEST: '{e2eUi:1}' });
    assert.deepEqual(model.secondsPerTest, DEFAULT_SECONDS_PER_TEST);
    assert.equal(model.warnings.length, 1);
  });
});

describe('weighSpec', () => {
  const model = { specOverhead: 2, secondsPerTest: { e2eUi: 1, integrationUi: 0.1, custom: 0.5 } };

  test('costs spec overhead plus tests times the per-test cost of its type', () => {
    assert.equal(weighSpec({ file: 'a', domain: 'e2eUi', tests: 8 }, model).cost, 10);
    assert.equal(weighSpec({ file: 'b', domain: 'integrationUi', tests: 50 }, model).cost, 7);
  });

  test('uses the custom cost for an unknown type', () => {
    assert.equal(weighSpec({ file: 'c', domain: 'other', tests: 4 }, model).cost, 4);
  });
});

describe('balanceIntoChunks', () => {
  const spec = (file, cost, domain = 'integrationUi', tests = 1) => ({ file, domain, tests, cost });

  test('balances by cost, not by file count', () => {
    // Round-robin by path gives a+c = 15 and b+d = 10; LPT gives a+d = 14 and b+c = 11.
    const chunks = balanceIntoChunks([spec('a', 10), spec('b', 6), spec('c', 5), spec('d', 4)], 2);
    assert.deepEqual(
      chunks.map((chunk) => [chunk.cost, chunk.specs.map((s) => s.file)]),
      [
        [14, ['a', 'd']],
        [11, ['b', 'c']],
      ],
    );
  });

  test('keeps a heavy e2e spec apart from many light integration specs', () => {
    const specs = [spec('e2e', 12, 'e2eUi', 20), ...Array.from({ length: 6 }, (_, i) => spec(`int-${i}`, 4, 'integrationUi', 30))];
    const chunks = balanceIntoChunks(specs, 2);
    assert.deepEqual(
      chunks.map((chunk) => chunk.cost),
      [20, 16],
    );
    assert.equal(chunks[0].specs[0].file, 'e2e');
  });

  test('never makes more chunks than files, and no empty chunks', () => {
    const chunks = balanceIntoChunks([spec('a', 1), spec('b', 1)], 5);
    assert.equal(chunks.length, 2);
    assert.ok(chunks.every((chunk) => chunk.specs.length === 1));
  });

  test('returns no chunks for no files', () => {
    assert.deepEqual(balanceIntoChunks([], 3), []);
  });

  test('is deterministic and groups files in a chunk by type, then path', () => {
    const specs = [spec('z', 1, 'integrationUi'), spec('y', 1, 'e2eUi'), spec('x', 1, 'integrationApi')];
    const first = balanceIntoChunks(specs, 1);
    assert.deepEqual(first, balanceIntoChunks(specs.toReversed(), 1));
    assert.deepEqual(
      first[0].specs.map((s) => s.file),
      ['y', 'x', 'z'],
    );
  });

  test('sums tests per chunk', () => {
    const [chunk] = balanceIntoChunks([spec('a', 1, 'e2eUi', 8), spec('b', 1, 'integrationUi', 30)], 1);
    assert.equal(chunk.tests, 38);
    assert.equal(describeChunk(chunk), '~2.0s, 38 tests, 2 file(s) (e2eUi: 1, integrationUi: 1)');
  });
});

describe('classifyFilesIntoDomains', () => {
  test('classifies by layer (integration/e2e) and interface (ui/api)', () => {
    const { domainFiles, unmatchedFiles } = classifyFilesIntoDomains(['cypress/integration/api/a.api.spec.js', 'cypress/integration/ui/b.ui.spec.js', 'cypress/e2e/api/c.api.spec.js', 'cypress/e2e/ui/d.ui.spec.js', 'cypress/other/e.spec.js']);
    assert.deepEqual(domainFiles, {
      integrationApi: ['cypress/integration/api/a.api.spec.js'],
      integrationUi: ['cypress/integration/ui/b.ui.spec.js'],
      e2eApi: ['cypress/e2e/api/c.api.spec.js'],
      e2eUi: ['cypress/e2e/ui/d.ui.spec.js'],
    });
    assert.deepEqual(unmatchedFiles, ['cypress/other/e.spec.js']);
  });
});
