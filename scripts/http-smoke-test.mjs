import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const endpoint = process.env.PHAROS_MCP_URL || "http://127.0.0.1:3001/mcp";
const token = process.env.MCP_AUTH_TOKEN || "local-pharos-test-token";
const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
  requestInit: { headers: { authorization: `Bearer ${token}` } },
});
const client = new Client({ name: "pharos-http-smoke-test", version: "0.1.0" });

function parseResult(response) {
  const text = response.content?.find((item) => item.type === "text")?.text;
  return text ? JSON.parse(text) : null;
}

try {
  await client.connect(transport);
  const listed = await client.listTools();
  assert.equal(listed.tools.length, 14);
  const response = await client.callTool({ name: "get_chain_info", arguments: {} });
  const chain = parseResult(response);
  assert.equal(chain.chainId, 1672);
  assert.equal(chain.chainIdMatches, true);
  console.log(JSON.stringify({
    status: "PASS",
    transport: "Streamable HTTP",
    endpoint,
    sessionCreated: Boolean(transport.sessionId),
    tools: listed.tools.length,
    chainId: chain.chainId,
    block: chain.latestBlock,
  }, null, 2));
} finally {
  await transport.terminateSession().catch(() => undefined);
  await client.close();
}
