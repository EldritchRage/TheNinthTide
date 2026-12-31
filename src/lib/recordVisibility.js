// Test fixtures remain available to the matching test account, not regular users.
export function visibleRecord(record, account = {}) {
    if (record.archived === true || record.status === "test_archived") return false;
    return !record.testRunId || (Boolean(account.testRunId) && account.testRunId === record.testRunId);
}
