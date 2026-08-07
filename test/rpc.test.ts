import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig } from "../src/config.js";
import { RpcClient } from "../src/rpc.js";
import { normalizeBlockTag } from "../src/validation.js";

test("default Pharos configuration is correct", () => {
  const config = loadConfig({});
  assert.equal(config.rpcUrl, "https://rpc.pharos.xyz");
  assert.equal(config.chainId, 1672);
  assert.equal(config.enableSendRawTransaction, false);
});

test("block tags are normalized safely", () => {
  assert.equal(normalizeBlockTag(undefined), "latest");
  assert.equal(normalizeBlockTag(42), "0x2a");
  assert.equal(normalizeBlockTag("42"), "0x2a");
  assert.equal(normalizeBlockTag("pending"), "pending");
  assert.throws(() => normalizeBlockTag("drop table"));
});

test("live Pharos RPC reports chain ID 1672", async () => {
  const rpc = new RpcClient("https://rpc.pharos.xyz");
  const chainId = await rpc.call<string>("eth_chainId");
  assert.equal(Number(BigInt(chainId)), 1672);
});
