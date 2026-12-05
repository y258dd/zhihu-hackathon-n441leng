import { test } from "node:test";
import assert from "node:assert/strict";
import { numberTokens, numbersPreserved } from "./polish.ts";

test("数字抽取会归一化千分位", () => {
  assert.deepEqual(numberTokens("Qty 5,000 pcs at USD 9.75"), ["5000", "9.75"]);
  assert.deepEqual(numberTokens("no digits here"), []);
});

test("润色前后数字必须完全一致", () => {
  assert.equal(
    numbersPreserved(
      "Qty 5,000 pcs at USD 9.75, 30% deposit, ship in 3-4 weeks",
      "Quantity: 5000 pc. Price USD 9.75. 30% deposit. Shipment in 3 to 4 weeks.",
    ),
    true,
  );
  assert.equal(numbersPreserved("Qty 5000 pcs", "Qty 5,000 pcs"), true);
});

test("新增、丢失或改写数字都会被拒绝", () => {
  assert.equal(numbersPreserved("USD 9.75", "USD 9.80"), false, "改写数字");
  assert.equal(numbersPreserved("USD 9.75", "USD 9.75 per pc, 2% discount"), false, "新增数字");
  assert.equal(numbersPreserved("5000 pcs, USD 9.75", "USD 9.75 only"), false, "丢失数字");
});
