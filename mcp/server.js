#!/usr/bin/env node
/**
 * The framework's MCP server, over stdio: `npm run mcp`, or registered for Claude Code in .mcp.json.
 *
 * It lets an agent run the whole framework: run tests and read their failures, triage flaky tests (suppress, extend,
 * exclude runs), read the plan and coverage, keep the bug log, edit l10n and colours keys, run the checks, and write
 * the reports. The tools live in mcp/tools.js; see docs/mcp.md. Changes are written to the workspace and never
 * committed.
 */
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const fs = require('fs');
const path = require('path');
const { tools, createContext } = require('./tools');

// Read, not required: package.json belongs to the project, not to the module that ships this server.
const { version } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));

/** Registers every tool on an MCP server; errors become tool results the agent can read, not protocol errors. */
function createServer(context = createContext()) {
  const server = new McpServer({ name: 'test-framework', version });
  for (const tool of tools) {
    server.registerTool(tool.name, { title: tool.title, description: tool.description, inputSchema: tool.input, annotations: tool.annotations }, async (args) => {
      try {
        const result = await tool.run(args || {}, context);
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      } catch (error) {
        return { isError: true, content: [{ type: 'text', text: error.message }] };
      }
    });
  }
  return server;
}

async function main() {
  // stdout carries the protocol: anything the framework's libraries print goes to stderr instead.
  console.log = console.error;
  console.info = console.error;
  await createServer().connect(new StdioServerTransport());
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { createServer };
