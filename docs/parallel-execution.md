# Parallel execution

Use this page to run the Cypress suite in parallel streams, locally or in Docker. `npm run test:parallel` runs
`scripts/parallel-cypress-runner.js`, which splits spec files into chunks of near-equal estimated duration, runs up to
`PARALLEL_STREAMS` chunks at once (default 3), and prints each stream's buffered output in order when all streams finish.
Each spec file's duration is estimated from its number of `it` blocks and its test type; see
[Chunk balancing](#chunk-balancing).

## Execution Flow

```
1. Pre-setup phase (sequential, optional)
   └─ Runs specs matching PRE_SETUP_PATTERN; skipped when the pattern is empty (default)

2. Discovery phase
   └─ Find all spec files matching SPEC_PATTERN or the default domain patterns
   └─ Filter out pre-setup files (already executed)

3. Weighing phase
   └─ Count the `it` blocks in each spec file and classify its type
   └─ Estimate its duration: spec overhead + tests × seconds per test of its type

4. Chunking Phase (based on CHUNK_STRATEGY), balanced by estimated duration

   A. Unified Strategy (default):
      └─ Combine all discovered tests (mixed domains)
      └─ Pack into N chunks: heaviest file first, each into the lightest chunk

   B. Domain-Separated Strategy:
      └─ Pack each domain independently into chunks
      └─ Keeps domain tests isolated; queues the longest chunks first

5. Parallel Execution Phase (Buffered Output)
   ├─ Stream 1 → test chunk
   ├─ Stream 2 → test chunk
   ├─ Stream 3 → test chunk
   └─ (up to PARALLEL_STREAMS concurrent)

6. Sequential Output Display
   └─ Show each stream's complete output in order

7. Execution Summary
   └─ Duration, pass/fail stats
```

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

**Domain-separated chunking:**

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

**Preview the chunk plan without running Cypress:**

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

- **`PARALLEL_STREAMS`** — number of parallel execution streams. Default `3`, e.g. `6`.
- **`CHUNK_STRATEGY`** — chunking strategy, `unified` or `domain`. Default `unified`.
- **`SPEC_PATTERN`** — custom glob pattern for test discovery. Default all domains, e.g.
  `cypress/integration/**/*.spec.js`.
- **`BROWSER`** — browser passed to `cypress run`. Default `chrome`. The CI workflow offers `chrome` and `edge`.
- **`WORKSPACE_ROOT`** — project root directory. Default `process.cwd()`, e.g. `/e2e` in Docker.
- **`CI`** — when `true`, the runner starts one Xvfb display per stream. The Docker image and the CI workflow set it.
- **`SPEC_OVERHEAD_SECONDS`** — estimated fixed cost of one spec file. Default `3`.
- **`SECONDS_PER_TEST`** — JSON object of estimated seconds per `it` block, by type. Keys you leave out keep their
  defaults; unknown keys and negative values are ignored with a warning. Example: `{"e2eUi":1.2}`.
- **`DRY_RUN`** — when `true`, prints the chunk plan and exits without starting Cypress.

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
The runner instead estimates each spec file's duration and packs chunks so their totals are close.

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

The runner supports two chunking strategies controlled by `CHUNK_STRATEGY`:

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

- Executes up to PARALLEL_STREAMS chunks concurrently
- Buffers output from each stream (prevents interleaving)
- Each stream uses unique Xvfb display number (:99, :100, :101, etc.)
- Stream-specific artifact folders prevent overwrites

### 6. Sequential Output Display

- After all streams complete, displays buffered output
- Each stream's output shown completely and separately
- Clear separators between streams

## Exit Codes

- **`0`** — all tests passed.
- **`1`** — pre-setup tests failed, or one or more parallel tasks failed.

The execution summary counts at the **spec-file level** (parsed from Cypress's `N of M failed` line), matching the
flaky-test analysis. Task (stream) failures are shown alongside for context.

## Troubleshooting

### Pre-setup specs not found

**Symptom:** `Can't run because no spec files were found` for the pre-setup pattern.

**Cause:** `PRE_SETUP_PATTERN` points to a file that does not exist.

**Solution:** Fix the glob, or set `PRE_SETUP_PATTERN` back to `''` to skip the phase. The runner unsets `SPEC_PATTERN`
for every stream, so a custom `SPEC_PATTERN` never overrides the pre-setup pattern.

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

**Cause:** Stream buffering issue.

**Solution:** Check that `stdio: 'pipe'` is properly configured for buffered streams in the runner script.

### Streams Finish at Very Different Times

**Cause:** The cost model does not match your suite, for example e2e tests that are much slower than the default
estimate.

**Solution:** Compare each stream's `Duration` with its estimate in the plan, recalibrate `SECONDS_PER_TEST` (see
[Chunk balancing](#chunk-balancing)), and check the new plan with `DRY_RUN=true`.

## Best Practices

- **Use appropriate stream count** — match available resources
- **Keep tests independent** — no shared state or dependencies
- **Use unique test data** — random names/IDs prevent conflicts
- **Monitor resource usage** — optimize stream count based on metrics
- **Check stream-specific artifacts** — each stream has its own folders
