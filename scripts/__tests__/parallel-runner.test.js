const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const {
  parseShard,
  shardFiles,
  resolveEngine,
  isAtLeast,
  recordedSeconds,
  nativeArgs,
  readCostModel,
  countTests,
  weighSpec,
  balanceIntoChunks,
  describeChunk,
  classifyFilesIntoDomains,
  DEFAULT_SECONDS_PER_TEST,
  DEFAULT_SPEC_OVERHEAD_SECONDS,
} = require('../parallel-cypress-runner');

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

describe('isAtLeast', () => {
  test('compares each part as a number', () => {
    assert.equal(isAtLeast('16.7.0', '16.7.0'), true);
    assert.equal(isAtLeast('16.10.0', '16.7.0'), true);
    assert.equal(isAtLeast('17.0.0', '16.7.0'), true);
    assert.equal(isAtLeast('16.6.9', '16.7.0'), false);
    assert.equal(isAtLeast('15.21.2', '16.7.0'), false);
  });
});

describe('resolveEngine', () => {
  const resolve = (overrides) => resolveEngine({ requested: '', cypressVersion: '16.7.0', chunkStrategy: 'unified', ...overrides });

  test('uses native when nothing is requested and Cypress supports it', () => {
    assert.deepEqual(resolve({}), { engine: 'native', warnings: [] });
  });

  test('falls back to cypress-start with a warning on an older or missing Cypress', () => {
    for (const cypressVersion of ['16.6.0', '']) {
      const { engine, warnings } = resolve({ cypressVersion });
      assert.equal(engine, 'cypress-start');
      assert.equal(warnings.length, 1);
    }
  });

  test('keeps CHUNK_STRATEGY=domain working when no engine is requested', () => {
    assert.deepEqual(resolve({ chunkStrategy: 'domain' }), { engine: 'cypress-start', warnings: [] });
  });

  test('honours an explicit engine and warns that native ignores domain chunks', () => {
    assert.deepEqual(resolve({ requested: 'cypress-start' }), { engine: 'cypress-start', warnings: [] });
    const { engine, warnings } = resolve({ requested: 'native', chunkStrategy: 'domain' });
    assert.equal(engine, 'native');
    assert.equal(warnings.length, 1);
  });

  test('refuses native on an older Cypress, and an unknown engine', () => {
    assert.throws(() => resolve({ requested: 'native', cypressVersion: '16.6.0' }), /needs Cypress 16\.7\.0/);
    assert.throws(() => resolve({ requested: 'fast' }), /not known/);
  });
});

describe('nativeArgs', () => {
  test('passes the workers and the specs heaviest first, ties by path', () => {
    const specs = [
      { file: 'b', cost: 1 },
      { file: 'c', cost: 9 },
      { file: 'a', cost: 1 },
    ];
    assert.deepEqual(nativeArgs(specs, 3), ['--workers', '3', '--spec', 'c,a,b']);
  });
});

describe('recordedSeconds', () => {
  test('takes the median of the latest five runs and ignores empty durations', () => {
    const run = (ms) => ({ specDurations: { a: ms } });
    // Oldest first: 90000 is the sixth-latest run, so it is left out.
    assert.deepEqual(recordedSeconds([run(90000), run(1000), run(5000), run(2000), run(4000), run(3000), run(0), {}]), { a: 3 });
  });

  test('replaces the estimate from the test count, and keeps the spec overhead', () => {
    const model = { specOverhead: 2, secondsPerTest: { custom: 0.5 }, recorded: { a: 12 } };
    assert.equal(weighSpec({ file: 'a', domain: 'custom', tests: 4 }, model).cost, 14);
    assert.equal(weighSpec({ file: 'b', domain: 'custom', tests: 4 }, model).cost, 4);
  });
});

describe('parseShard', () => {
  test('reads index/total, and no shard from an empty value', () => {
    assert.deepEqual(parseShard('2/4'), { index: 2, total: 4 });
    assert.equal(parseShard(''), null);
  });

  test('refuses malformed and out-of-range values', () => {
    for (const value of ['2', '0/2', '3/2', '1/0', 'a/b', '1/2/3', '-1/2']) assert.throws(() => parseShard(value), /is not valid/, value);
  });
});

describe('shardFiles', () => {
  const model = { specOverhead: 3, secondsPerTest: { custom: 1 } };
  const specs = Array.from({ length: 7 }, (_, i) => ({ file: `s${i}`, domain: 'custom', tests: i * 5 + 1 }));
  const sharesOf = (total, costModel = model) => Array.from({ length: total }, (_, i) => [...shardFiles(specs, { index: i + 1, total }, costModel)]);

  test('gives every spec to exactly one shard', () => {
    for (const total of [1, 2, 3, 7, 10])
      assert.deepEqual(
        sharesOf(total).flat().toSorted(),
        specs.map((spec) => spec.file),
      );
  });

  test('ignores recorded durations, so machines that read different ledgers still agree', () => {
    assert.deepEqual(sharesOf(3, { ...model, recorded: { s0: 500, s6: 1 } }), sharesOf(3));
  });

  test('leaves a shard empty when there are more machines than specs', () => {
    assert.equal(shardFiles(specs, { index: 8, total: 8 }, model).size, 0);
  });
});
