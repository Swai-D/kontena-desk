import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv, toCsv } from "../src/lib/csv";

test("parseCsv handles a BOM, CRLF line endings and trailing blank lines", () => {
  const rows = parseCsv("\uFEFFName,Type\r\nExample Ltd,SHIPPING_LINE\r\n\r\n");
  assert.deepEqual(rows, [
    ["Name", "Type"],
    ["Example Ltd", "SHIPPING_LINE"],
  ]);
});

test("parseCsv keeps commas, quotes and newlines inside quoted fields", () => {
  const rows = parseCsv('Name,Notes\r\n"Example, Ltd","He said ""hello""\nnext line"\r\n');
  assert.deepEqual(rows, [
    ["Name", "Notes"],
    ["Example, Ltd", 'He said "hello"\nnext line'],
  ]);
});

test("parseCsv preserves empty cells and only drops fully blank rows", () => {
  const rows = parseCsv("a,b,c\n,\n1,,3\n,2,\n");
  assert.deepEqual(rows, [
    ["a", "b", "c"],
    ["1", "", "3"],
    ["", "2", ""],
  ]);
});

test("parseCsv throws when a quoted field is never closed", () => {
  assert.throws(() => parseCsv('Name,Note\n"Example,unclosed'), /Unclosed quote/);
});

test("toCsv escapes special cells and round-trips through parseCsv", () => {
  const rows = [
    ["Name", "Notes"],
    ["Example, Ltd", 'He said "hello"'],
    ["Line\nBreak", null],
    ["Plain", 150_000],
  ];
  const csv = toCsv(rows);
  assert.equal(csv.startsWith("\uFEFF"), true);
  assert.deepEqual(parseCsv(csv), [
    ["Name", "Notes"],
    ["Example, Ltd", 'He said "hello"'],
    ["Line\nBreak", ""],
    ["Plain", "150000"],
  ]);
});
