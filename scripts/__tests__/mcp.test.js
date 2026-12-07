const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { tools, testArgs, IS_PLAYWRIGHT, ToolError } = require('../../mcp/tools');

const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
const bug = (overrides = {}) => ({
  id: 'BUG-CART-001',
  module: 'Shop',
  submodule: 'Cart',
  severity: 'High',
  status: 'Open',
  description: 'd',
  expectedBehavior: 'e',
  actualBehavior: 'a',
  endpoint: null,
  reproducible: true,
  dateReported: '2026-12-01',
  affectedFields: [],
  notes: '',
  ...overrides,
});

/** A context with an in-memory bug log and a model that references the given bug ids. */
function fakeContext({ bugs = [bug()], referenced = [] } = {}) {
  const state = { bugs, commands: [] };
  return {
    state,
    readBugLog: () => state.bugs,
    writeBugLog: async (next) => {
      state.bugs = next;
    },
    today: () => '2026-12-07',
    model: () => ({ bugs: state.bugs.map((entry) => ({ id: entry.id, referenced: referenced.includes(entry.id) })), local: { available: true, run: { id: 'r1' }, coverage: {}, failures: [] } }),
    runCommand: async (command, args, options) => {
      state.commands.push({ command, args, options });
      return { exitCode: 0, output: 'done', timedOut: false };
    },
  };
}

describe('MCP tools', () => {
  test('every tool has a unique name, a description, an input shape, and a run function', () => {
    assert.equal(new Set(tools.map((tool) => tool.name)).size, tools.length);
    for (const tool of tools) {
      assert.match(tool.name, /^[a-z][a-z0-9_]*$/, tool.name);
      assert.ok(tool.description.length > 20, tool.name);
      assert.equal(typeof tool.input, 'object', tool.name);
      assert.equal(typeof tool.run, 'function', tool.name);
    }
  });

  test('add_bug writes every field in the log order, opens the bug, and refuses a duplicate id', async () => {
    const context = fakeContext({ bugs: [] });
    const fields = { id: 'BUG-CART-002', module: 'Shop', submodule: 'Cart', severity: 'Medium', description: 'd', expectedBehavior: 'e', actualBehavior: 'a' };
    await byName.add_bug.run(fields, context);
    assert.deepEqual(Object.keys(context.state.bugs[0]), ['id', 'module', 'submodule', 'severity', 'status', 'description', 'expectedBehavior', 'actualBehavior', 'endpoint', 'reproducible', 'dateReported', 'affectedFields', 'notes']);
    assert.equal(context.state.bugs[0].status, 'Open');
    assert.equal(context.state.bugs[0].dateReported, '2026-12-07');
    await assert.rejects(byName.add_bug.run(fields, context), /already in the bug log/);
  });

  test('update_bug moves status forward only and refuses unknown fields', async () => {
    const context = fakeContext();
    await byName.update_bug.run({ id: 'BUG-CART-001', changes: { status: 'Resolved' } }, context);
    assert.equal(context.state.bugs[0].status, 'Resolved');
    await assert.rejects(byName.update_bug.run({ id: 'BUG-CART-001', changes: { status: 'Open' } }, context), /forward only/);
    await assert.rejects(byName.update_bug.run({ id: 'BUG-CART-001', changes: { colour: 'red' } }, context), /Unknown bug field/);
    await assert.rejects(byName.update_bug.run({ id: 'BUG-CART-001', changes: { id: 'BUG-CART-009' } }, context), /do not change/);
  });

  test('delete_bug refuses a bug a spec still references', async () => {
    await assert.rejects(byName.delete_bug.run({ id: 'BUG-CART-001' }, fakeContext({ referenced: ['BUG-CART-001'] })), /still referenced/);
    const context = fakeContext();
    await byName.delete_bug.run({ id: 'BUG-CART-001' }, context);
    assert.deepEqual(context.state.bugs, []);
  });

  test('run_tests passes the filters the framework supports and returns the saved run', async () => {
    const context = fakeContext();
    const spec = IS_PLAYWRIGHT ? 'playwright/integration/ui/cart-page.ui.spec.js' : 'cypress/integration/ui/cart-page.ui.spec.js';
    const result = await byName.run_tests.run({ spec, env: 'qa' }, context);
    assert.deepEqual(context.state.commands[0].args, ['test', '--', ...testArgs({ spec })]);
    assert.deepEqual(context.state.commands[0].options.env, { TARGET_ENV: 'qa' });
    assert.equal(result.run.id, 'r1');
    await assert.rejects(byName.run_tests.run({ spec: 'missing.spec.js' }, context), /No spec file/);
    if (IS_PLAYWRIGHT) assert.deepEqual(testArgs({ grep: 'Cart', project: 'integration-ui' }), ['-g', 'Cart', '--project=integration-ui']);
    else assert.throws(() => testArgs({ grep: 'Cart' }), ToolError);
  });

  test('the server lists every tool and answers a read over stdio', async () => {
    const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
    const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
    const client = new Client({ name: 'test', version: '1' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(__dirname, '..', '..', 'mcp', 'server.js')], stderr: 'ignore' }));
    try {
      const listed = await client.listTools();
      assert.deepEqual(listed.tools.map((tool) => tool.name).toSorted(), tools.map((tool) => tool.name).toSorted());
      const result = await client.callTool({ name: 'l10n_list', arguments: { prefix: 'zzz-no-such-key' } });
      assert.equal(result.isError, undefined);
      assert.equal(JSON.parse(result.content[0].text).count, 0);
      const refused = await client.callTool({ name: 'delete_bug', arguments: { id: 'BUG-NONE-999' } });
      assert.equal(refused.isError, true);
    } finally {
      await client.close();
    }
  });
});
