# Parallel execution

Use this page to run the Cypress suite in parallel, on one machine or split across several CI machines. `npm run test:parallel` runs
`scripts/parallel-cypress-runner.js`, which estimates how long each spec file takes and runs up to `PARALLEL_STREAMS`
at once (default 3).

## Parallel engines

`PARALLEL_ENGINE` chooses what runs the specs:

- **`native`** — one `cypress run --workers`, which needs Cypress 16.7.0 or later but not Cypress Cloud. Each worker (a
  Cypress process) takes the next spec when it finishes one. The runner passes the specs heaviest first, so a long spec
  does not start last. Each spec's output appears when that spec finishes.
- **`cypress-start`** — one `cypress run` per stream, each with a fixed chunk of specs of near-equal estimated duration.
  Output appears stream by stream after all streams finish. Choose it for `CHUNK_STRATEGY=domain` or an older Cypress.

```bash
PARALLEL_ENGINE=cypress-start npm run test:parallel
```

If you leave `PARALLEL_ENGINE` empty, the runner uses `native`, except in two cases where it uses `cypress-start`:

- `CHUNK_STRATEGY=domain` is set.
- The installed Cypress is older than 16.7.0. The runner prints a warning.

If you set `PARALLEL_ENGINE=native` with an older Cypress, or an unknown engine, the runner stops with exit code 1.

With the `native` engine, `setupNodeEvents` runs in every worker, so a variable set there is not shared between workers.
`before:run` and `after:run` fire once. See the
[Cypress parallelization guide](https://docs.cypress.io/app/guides/parallelization).

## Several CI machines

`SHARD=index/total` makes a machine run one share of the specs. It works with both engines and needs no Cypress Cloud.
Start each machine with its own index, counted from 1:

```bash
SHARD=1/2 npm run test:parallel   # first machine
SHARD=2/2 npm run test:parallel   # second machine
```

The runner balances the shares by [estimates from the test count](#estimates-from-the-test-count), where Cypress's own
`--shard` counts files. It does not use recorded durations for this split. Each machine computes the split alone, and two
machines that read different ledgers could both leave out the same spec. Give every machine the same `SPEC_PATTERN`,
`SPEC_OVERHEAD_SECONDS`, and `SECONDS_PER_TEST`.

- A machine without specs passes. This happens when there are more machines than spec files.
- Pre-setup specs run on every machine.
- Report names end in `-shard-<index>`, so you can copy the reports of all machines into one folder.

In GitHub Actions, set the `machines` input of the weekly workflow. Its `collect-results` job merges the results, then
records one ledger entry and builds the sign-off report. In another CI system, run `scripts/collect-test-results.js`
once, after merging. If each machine runs it with the same run id, the ledger keeps only the first machine's results.

Each machine adds its own startup time. Add machines when the tests take much longer than that startup.

## Execution Flow

1. **Pre-setup** (optional): runs the specs matching `PRE_SETUP_PATTERN`; skipped when the pattern is empty (default).
2. **Discovery**: finds the spec files matching `SPEC_PATTERN`, or the default domain patterns.
3. **Sharding** (optional): keeps this machine's share of the specs when `SHARD` is set.
4. **Weighing**: estimates each spec's duration from recorded runs, or from its number of `it` blocks and its type.
5. **Execution**: `native` orders the specs heaviest first; `cypress-start` packs them into chunks by `CHUNK_STRATEGY`.
6. **Summary**: prints the result and sets the [exit code](#exit-codes).

## Usage

### Local Execution

**Default (3 parallel streams, all tests, unified chunking):**

```bash
npm run test:parallel
```

**Custom stream count:**

```bash
PARALLEL_STREAMS=6 npm run test:parallel
```

**Domain-separated chunking (uses the `cypress-start` engine):**

```bash
CHUNK_STRATEGY=domain npm run test:parallel
```

**Custom spec pattern:**

```bash
SPEC_PATTERN="cypress/integration/api/**/*.spec.js" npm run test:parallel
```

**Combined options:**

```bash
PARALLEL_STREAMS=4 CHUNK_STRATEGY=domain npm run test:parallel
```

**Preview the spec order or chunk plan without running Cypress:**

```bash
DRY_RUN=true PARALLEL_STREAMS=4 npm run test:parallel
```

**Tune the cost model:**

```bash
SPEC_OVERHEAD_SECONDS=4 SECONDS_PER_TEST='{"e2eUi":1.2,"integrationApi":0.4}' npm run test:parallel
```

### Docker Execution

**Build and run with defaults:**

```bash
docker build -t cypress-tests .
docker run cypress-tests
```

**Override parallel streams:**

```bash
docker run -e PARALLEL_STREAMS=6 cypress-tests
```

**Domain-separated chunking:**

```bash
docker run -e CHUNK_STRATEGY=domain cypress-tests
```

**With custom spec pattern:**

```bash
docker run -e SPEC_PATTERN="cypress/integration/api/**/*.spec.js" cypress-tests
```

**With specific browser:**

```bash
docker run -e BROWSER=chrome -e PARALLEL_STREAMS=4 cypress-tests
```

**Combined options:**

```bash
docker run -e PARALLEL_STREAMS=4 -e CHUNK_STRATEGY=domain -e BROWSER=chrome cypress-tests
```

### Sequential Execution (Fallback)

```bash
npm run test
docker run cypress-tests npm run test
```

## Test Discovery

### Default Patterns (when SPEC_PATTERN not set)

- **Integration API tests** — `cypress/integration/api/**/*.api.spec.js`
- **Integration UI tests** — `cypress/integration/ui/**/*.ui.spec.js`
- **E2E API tests** — `cypress/e2e/**/*.api.spec.js`
- **E2E UI tests** — `cypress/e2e/**/*.ui.spec.js`

### Custom Pattern (when SPEC_PATTERN is set)

Discovers all files matching the provided glob pattern. Files are classified by domain for weighing and reporting, then
combined into unified chunks. Files that match no domain pattern trigger a warning, run as a separate `custom` group, and
are weighed with the `custom` per-test cost.

## Configuration

### Environment Variables

- **`PARALLEL_ENGINE`** — `native` or `cypress-start`. Empty by default; see [Parallel engines](#parallel-engines).
- **`PARALLEL_STREAMS`** — number of specs that run at once: streams, or workers with `native`. Default `3`, e.g. `6`.
- **`SHARD`** — share of the specs this machine runs, e.g. `2/4`. Empty by default, which runs all specs; see
  [Several CI machines](#several-ci-machines).
- **`CHUNK_STRATEGY`** — chunking strategy of the `cypress-start` engine, `unified` or `domain`. Default `unified`.
- **`SPEC_PATTERN`** — custom glob pattern for test discovery. Default all domains, e.g.
  `cypress/integration/**/*.spec.js`.
- **`BROWSER`** — browser passed to `cypress run`. Default `chrome`. The CI workflow offers `chrome` and `edge`.
- **`WORKSPACE_ROOT`** — project root directory. Default `process.cwd()`, e.g. `/e2e` in Docker.
- **`CI`** — when `true` on Linux, the `cypress-start` engine starts one Xvfb display (a virtual screen) per stream, and the runner
  fetches the ledger before reading durations. The Docker image and the CI workflow set it.
- **`SPEC_OVERHEAD_SECONDS`** — estimated fixed cost of one spec file. Default `3`.
- **`SECONDS_PER_TEST`** — JSON object of estimated seconds per `it` block, by type. Keys you leave out keep their
  defaults; unknown keys and negative values are ignored with a warning. Example: `{"e2eUi":1.2}`. When it is set, the
  runner ignores [recorded durations](#recorded-durations).
- **`DRY_RUN`** — when `true`, prints the spec order or chunk plan and exits without starting Cypress.

To run setup specs before the parallel phase, set `PRE_SETUP_PATTERN` at the top of
`scripts/parallel-cypress-runner.js` to their glob. If a pre-setup spec fails, the runner stops before the parallel
phase.

### Recommended Stream Counts

- **2–3 streams** — local development, basic CI. 2–4 CPU cores, 4–8 GB memory.
- **4–6 streams** — standard CI/CD pipelines. 4–8 CPU cores, 8–16 GB memory.
- **8+ streams** — high-performance CI environments. 8+ CPU cores, 16+ GB memory.

**Warning:** Too many streams can cause:

- Resource contention and slower execution
- Test flakiness due to resource starvation
- Memory issues

## How It Works

### 1. Pre-setup specs (sequential, optional)

- Pattern: `PRE_SETUP_PATTERN` in `scripts/parallel-cypress-runner.js`; empty by default, so the phase is skipped
- Runs first, before parallel execution, with real-time output
- If it fails, aborts the entire execution
- Uses folder name `pre-setup` for artifacts

### 2. Test Discovery

- Scans for tests matching SPEC_PATTERN or default domain patterns
- Filters out pre-setup tests (already executed)
- Classifies files by domain (for reporting purposes)

### 3. Chunk balancing

Round-robin by file count balances poorly: an 8-test e2e spec and a 60-test integration UI spec can take the same time.
The runner instead estimates each spec file's duration. The `cypress-start` engine packs chunks so their totals are close;
the `native` engine starts the heaviest specs first.

#### Recorded durations

CI records how long each spec ran in the [test-run ledger](flaky-test-analysis.md). The estimate is
`SPEC_OVERHEAD_SECONDS` plus the median of the spec's latest five recorded durations. A local run reads the copy of the
ledger that git fetched last; to update it, run `git fetch origin test-results`.

#### Estimates from the test count

The runner uses this estimate for a spec without a recorded duration, such as a new one.

**Estimated cost of a spec file** = `SPEC_OVERHEAD_SECONDS` + number of `it` blocks × seconds per test of its type.

| Type             | Path pattern                               | Default seconds per test |
| ---------------- | ------------------------------------------ | ------------------------ |
| `integrationApi` | `cypress/integration/api/**/*.api.spec.js` | `0.2`                    |
| `integrationUi`  | `cypress/integration/ui/**/*.ui.spec.js`   | `0.1`                    |
| `e2eApi`         | `cypress/e2e/**/*.api.spec.js`             | `0.3`                    |
| `e2eUi`          | `cypress/e2e/**/*.ui.spec.js`              | `0.5`                    |
| `custom`         | anything else matched by `SPEC_PATTERN`    | `0.3`                    |

The defaults come from this project's mochawesome reports: API tests wait on the network, e2e tests walk whole user
flows, and integration UI tests are short. Recalibrate them for your suite: divide the test time of each type in
`cypress/reports/separate-reports/*.json` by its number of tests.

**Counting `it` blocks.** The runner parses each spec with espree and counts `it` and `specify` calls. It leaves out
`it.skip`, `xit`, and every test inside `describe.skip`, `context.skip`, or `xdescribe`. A test created inside a loop
counts once, so raise the type's cost if a spec generates many tests from a data table. If a spec does not parse, the
runner counts lines that start with `it(` or `specify(`.

**Packing.** Spec files are sorted heaviest first; each goes into the chunk with the lowest estimated total
(longest-processing-time-first). Ties break on file path, so the same files always give the same chunks. Inside a chunk,
files are grouped by type, then sorted by path.

### 4. Chunking Strategies

These strategies apply to the `cypress-start` engine only. It supports two chunking strategies controlled by `CHUNK_STRATEGY`:

#### A. Unified Strategy (default: `CHUNK_STRATEGY=unified`)

- **Combines all discovered tests** from all domains into a single pool
- Packs files into chunks of near-equal **estimated duration**
- Number of chunks = `min(PARALLEL_STREAMS, total number of test files)`
- Chunks are named: `stream-{N}` (e.g., `stream-1`, `stream-2`)
- Each chunk contains a mix of tests from different domains

**When to use:**

- Fastest overall execution time
- Maximum parallelization
- Simple reporting structure
- Tests are fully independent

**Example output:**

```
Cost model: 3s per spec file + per test integrationApi 0.2s, integrationUi 0.1s, e2eApi 0.3s, e2eUi 0.5s, custom 0.3s

Unified Chunking Strategy (balanced by estimated duration):
  Total files: 6, total tests: 220
  stream-1: ~17.4s, 71 tests, 2 file(s) (integrationApi: 1, integrationUi: 1)
  stream-2: ~15.0s, 90 tests, 2 file(s) (integrationUi: 2)
  stream-3: ~15.1s, 59 tests, 2 file(s) (e2eUi: 1, integrationUi: 1)
```

#### B. Domain-Separated Strategy (`CHUNK_STRATEGY=domain`)

- **Packs each domain independently** into chunks of near-equal estimated duration
- Keeps domain tests isolated (no mixing)
- Each domain creates its own set of chunks
- Chunks are named: `{domainKey}-{N}` (e.g., `integrationApi-1`, `e2eUi-2`)
- Total tasks can exceed PARALLEL_STREAMS (limited by concurrency control); they are queued longest first

**When to use:**

- Domain isolation is required
- Different domains have different characteristics
- Better organization in reporting
- Debugging specific domain issues

**Example output:**

```
Domain-Separated Chunking Strategy (balanced by estimated duration):
  Integration API Tests: 1 file(s), 1 chunk(s)
    integrationApi-1: ~11.6s, 43 tests, 1 file(s) (integrationApi: 1)
  Integration UI Tests: 4 file(s), 2 chunk(s)
    integrationUi-1: ~14.8s, 88 tests, 2 file(s) (integrationUi: 2)
    integrationUi-2: ~14.1s, 81 tests, 2 file(s) (integrationUi: 2)
  E2E UI Tests: 1 file(s), 1 chunk(s)
    e2eUi-1: ~7.0s, 8 tests, 1 file(s) (e2eUi: 1)
  Total tasks: 4 (queued longest first)
```

**Note:** With domain-separated strategy, total tasks can exceed PARALLEL_STREAMS, but only PARALLEL_STREAMS will run
concurrently. Remaining tasks queue, longest estimated first, and execute as streams become available.

### 5. Parallel Execution

- Runs up to `PARALLEL_STREAMS` specs (`native`) or chunks (`cypress-start`) at once
- `cypress-start` buffers each stream's output, and in CI gives each stream its own Xvfb display
- All streams write to the same report and screenshot folders; each spec gets its own files

### 6. Sequential Output Display (`cypress-start`)

- After all streams complete, displays buffered output
- Each stream's output shown completely and separately
- Clear separators between streams

## Exit Codes

- **`0`** — all tests passed.
- **`1`** — a test failed, a pre-setup test failed, or the runner could not start with the given settings.

Cypress itself exits with the number of failed tests; the runner returns `1` with either engine.

With `cypress-start`, the execution summary counts at the **spec-file level** (parsed from Cypress's `N of M failed` line), matching the
flaky-test analysis. Task (stream) failures are shown alongside for context.

## Troubleshooting

### Pre-setup specs not found

**Symptom:** `Can't run because no spec files were found` for the pre-setup pattern.

**Cause:** `PRE_SETUP_PATTERN` points to a file that does not exist.

**Solution:** Fix the glob, or set `PRE_SETUP_PATTERN` back to `''` to skip the phase.

### Tests Failing in Parallel but Not Sequential

**Cause:** Test dependencies on shared state or timing issues.

**Solution:**

- Ensure test independence
- Use unique test data (random names/IDs)
- Check for race conditions with shared resources
- Review data cleanup strategies

### Slower Than Sequential

**Cause:** Resource contention or overhead from too many streams.

**Solution:**

- Reduce PARALLEL_STREAMS (try 2, then 3, then 4)
- Check system resource usage during execution
- Ensure sufficient CPU/memory available

### Output Not Displaying

**Cause:** The `cypress-start` engine prints each stream's output after all streams finish.

**Solution:** Wait for the run to end, or use `PARALLEL_ENGINE=native`, which prints each spec when it finishes.

### Streams Finish at Very Different Times

**Cause:** The `cypress-start` engine fixes its chunks before the run, and the estimates do not match your suite.

**Solution:** Use `PARALLEL_ENGINE=native`, where a free worker takes the next spec. To stay on `cypress-start`, compare each stream's `Duration` with its estimate in the plan, recalibrate `SECONDS_PER_TEST` (see
[Chunk balancing](#chunk-balancing)), and check the new plan with `DRY_RUN=true`.

## Best Practices

- **Use appropriate stream count** — match available resources
- **Keep tests independent** — no shared state or dependencies
- **Use unique test data** — random names/IDs prevent conflicts
- **Monitor resource usage** — optimize stream count based on metrics
