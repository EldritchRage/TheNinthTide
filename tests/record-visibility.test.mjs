import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleRecord } from "../src/lib/recordVisibility.js";

test("normal accounts see real records but no archived or test fixtures", () => {
    assert.equal(visibleRecord({ name: "Opening" }), true);
    for (const record of [{ archived: true }, { status: "test_archived" }, { testRunId: "run-a" }]) {
        assert.equal(visibleRecord(record), false);
        assert.equal(visibleRecord(record, { role: "admin" }), false);
    }
});
test("test accounts see only matching active fixtures", () => {
    const account = { testRunId: "run-a" };
    assert.equal(visibleRecord({ testRunId: "run-a" }, account), true);
    assert.equal(visibleRecord({ testRunId: "run-b" }, account), false);
    assert.equal(visibleRecord({ testRunId: "run-a", archived: true }, account), false);
});
