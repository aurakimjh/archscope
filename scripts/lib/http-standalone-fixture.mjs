// Exact loopback fixture acceptance. Export only bounded counters/booleans;
// controller IDs, process identities and raw captured traffic stay private.
const counters = ['observed', 'captured', 'persisted', 'unattributed', 'dropped', 'kernelDropped', 'parseFailed', 'passthrough'];
const validCounter = value => Number.isSafeInteger(value) && value >= 0;

export function assessStandaloneFixture({ origin, replies, stopped, stats, page }) {
  const expected = [
    { path: '/redirect', method: 'GET', status: 302 },
    { path: '/final?a=1&a=2', method: 'POST', status: 201 },
  ];
  const replyMatches = replies?.length === 2 && replies[0]?.status === 302 &&
    replies[0]?.body === 'fixture-redirect' && replies[1]?.status === 201 &&
    replies[1]?.body === JSON.stringify({ marker: 'fixture-response', received: 'x=one&x=two&marker=fixture-request' });
  const counts = Object.fromEntries(counters.map(key => [key, validCounter(stats?.[key]) ? stats[key] : null]));
  const stateFinalized = stopped?.state === 'finalized' && stats?.state === 'finalized';
  const rowCount = validCounter(page?.total) ? page.total : null;
  const rows = Array.isArray(page?.items) ? page.items : [];
  const exactRows = rowCount === 2 && rows.length === 2 && !page.nextCursor && expected.every(want =>
    rows.filter(row => {
      const tx = row?.transaction;
      try { return new URL(tx.url).href === new URL(want.path, origin).href && tx.method === want.method && tx.statusCode === want.status; }
      catch { return false; }
    }).length === 1);
  const counterMatches = counts.observed === 2 && counts.captured === 2 && counts.persisted === 2 &&
    counts.unattributed === 0 && counts.dropped === 0 && counts.kernelDropped === 0 && counts.parseFailed === 0 && counts.passthrough === 0;
  let reason = 'fixture_verified';
  if (!replyMatches) reason = 'origin_response_mismatch';
  else if (!stateFinalized) reason = 'not_finalized';
  else if (Object.values(counts).some(value => value === null)) reason = 'invalid_counters';
  else if (counts.unattributed > 0) reason = 'unattributed_traffic';
  else if (!counterMatches) reason = 'capture_counter_mismatch';
  else if (!exactRows) reason = 'fixture_row_mismatch';
  return { passed: reason === 'fixture_verified', reason, replyMatches: Boolean(replyMatches), stateFinalized, counts, rowCount, exactRows };
}
