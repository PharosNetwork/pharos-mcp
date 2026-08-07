import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [new URL("../dist/src/index.js", import.meta.url).pathname],
  env: {
    ...process.env,
    PHAROS_RPC_URL: "https://rpc.pharos.xyz",
    PHAROS_CHAIN_ID: "1672",
    PHAROS_NATIVE_SYMBOL: "PROS",
    ENABLE_SEND_RAW_TRANSACTION: "true",
  },
  stderr: "pipe",
});

const client = new Client({ name: "pharos-smoke-test", version: "0.1.0" });
const results = [];
const emptyHash = `0x${"00".repeat(32)}`;

const pause = () => new Promise((resolve) => setTimeout(resolve, 180));

function parseResult(response) {
  const text = response.content?.find((item) => item.type === "text")?.text;
  return text ? JSON.parse(text) : null;
}

try {
  await client.connect(transport);
  const listed = await client.listTools();
  assert.ok(listed.tools.length >= 14);
  results.push({ test: "tools/list", status: "PASS", tools: listed.tools.length });

  const chainResponse = await client.callTool({ name: "get_chain_info", arguments: {} });
  const chain = parseResult(chainResponse);
  assert.equal(chain.chainId, 1672);
  assert.equal(chain.chainIdMatches, true);
  results.push({ test: "get_chain_info", status: "PASS", chainId: chain.chainId, block: chain.latestBlock });

  await pause();
  const blockNumberResponse = await client.callTool({ name: "get_block_number", arguments: {} });
  const blockNumber = parseResult(blockNumberResponse);
  assert.ok(BigInt(blockNumber.blockNumber) > 0n);
  results.push({ test: "get_block_number", status: "PASS", block: blockNumber.blockNumber });

  const balanceResponse = await client.callTool({
    name: "get_balance",
    arguments: { address: "0x0000000000000000000000000000000000000000" },
  });
  const balance = parseResult(balanceResponse);
  assert.equal(balance.balanceWei, "0");
  results.push({ test: "get_balance", status: "PASS", balance: `${balance.balance} ${balance.symbol}` });

  const gasResponse = await client.callTool({ name: "get_gas_price", arguments: {} });
  const gas = parseResult(gasResponse);
  assert.ok(BigInt(gas.gasPriceWei) > 0n);
  results.push({ test: "get_gas_price", status: "PASS", gasPriceGwei: gas.gasPriceGwei });

  await pause();
  const nonceResponse = await client.callTool({
    name: "get_transaction_count",
    arguments: { address: "0x0000000000000000000000000000000000000000", block: "pending" },
  });
  const nonce = parseResult(nonceResponse);
  assert.equal(nonce.nonce, "0");
  results.push({ test: "get_transaction_count", status: "PASS", nonce: nonce.nonce });

  await pause();
  const blockResponse = await client.callTool({ name: "get_block", arguments: { block: "latest" } });
  const block = parseResult(blockResponse);
  assert.ok(block.number);
  results.push({ test: "get_block", status: "PASS", block: Number(BigInt(block.number)) });

  await pause();
  const txResponse = await client.callTool({ name: "get_transaction", arguments: { hash: emptyHash } });
  assert.equal(parseResult(txResponse), null);
  results.push({ test: "get_transaction", status: "PASS", result: "unknown hash returned null" });

  await pause();
  const receiptResponse = await client.callTool({ name: "get_transaction_receipt", arguments: { hash: emptyHash } });
  assert.equal(parseResult(receiptResponse), null);
  results.push({ test: "get_transaction_receipt", status: "PASS", result: "unknown hash returned null" });

  await pause();
  const codeResponse = await client.callTool({
    name: "get_code",
    arguments: { address: "0x0000000000000000000000000000000000000000" },
  });
  assert.equal(parseResult(codeResponse).code, "0x");
  results.push({ test: "get_code", status: "PASS", result: "0x" });

  await pause();
  const storageResponse = await client.callTool({
    name: "get_storage_at",
    arguments: { address: "0x0000000000000000000000000000000000000000", position: "0x0" },
  });
  const storage = parseResult(storageResponse);
  assert.match(storage.value, /^0x[0-9a-fA-F]+$/);
  results.push({ test: "get_storage_at", status: "PASS", value: storage.value });

  const estimateResponse = await client.callTool({
    name: "estimate_gas",
    arguments: {
      transaction: {
        from: "0x0000000000000000000000000000000000000000",
        to: "0x0000000000000000000000000000000000000000",
        value: "0x0",
      },
    },
  });
  const estimate = parseResult(estimateResponse);
  assert.equal(estimate.gas, "21000");
  results.push({ test: "estimate_gas", status: "PASS", gas: estimate.gas });

  const callResponse = await client.callTool({
    name: "eth_call",
    arguments: { transaction: { to: "0x0000000000000000000000000000000000000000", data: "0x" } },
  });
  const call = parseResult(callResponse);
  assert.equal(call.result, "0x");
  results.push({ test: "eth_call", status: "PASS", result: call.result });

  await pause();
  const logsResponse = await client.callTool({
    name: "get_logs",
    arguments: { fromBlock: "latest", toBlock: "latest" },
  });
  const logs = parseResult(logsResponse);
  assert.ok(Array.isArray(logs));
  results.push({ test: "get_logs", status: "PASS", logs: logs.length });

  const account = privateKeyToAccount(generatePrivateKey());
  const rawTransaction = await account.signTransaction({
    chainId: 1672,
    nonce: 0,
    to: account.address,
    value: 0n,
    gas: 21_000n,
    gasPrice: 10_000_000_000n,
  });
  const sendResponse = await client.callTool({
    name: "send_raw_transaction",
    arguments: { rawTransaction },
  });
  const send = parseResult(sendResponse);
  assert.equal(sendResponse.isError, true);
  assert.match(send.error.message.toLowerCase(), /fund|balance|gas|insufficient|invalid_account_address/);
  results.push({
    test: "send_raw_transaction",
    status: "PASS",
    result: "RPC received a correctly signed Pharos transaction and rejected the new empty signer account; nothing was broadcast",
    signer: account.address,
  });

  console.log(JSON.stringify({ status: "PASS", results }, null, 2));
} finally {
  await client.close();
}
