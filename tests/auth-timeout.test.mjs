import { test } from "node:test";
import assert from "node:assert/strict";
import { withTimeout } from "../src/lib/withTimeout.js";

test("authentication timeouts preserve success and provider errors", async () => {
    assert.equal(await withTimeout(Promise.resolve("signed-in"), 100, "timeout"), "signed-in");
    const providerError = new Error("Selection canceled");
    await assert.rejects(withTimeout(Promise.reject(providerError), 100, "timeout"), (error) => error === providerError);
});

test("an unresponsive provider stops waiting with an actionable error", async () => {
    await assert.rejects(withTimeout(new Promise(() => {}), 5, "Reopen the app and retry"), /Reopen the app and retry/);
});
