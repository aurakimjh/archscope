import test from 'node:test';
import assert from 'node:assert/strict';
import { assessStandaloneFixture } from './lib/http-standalone-fixture.mjs';

const origin = 'http://127.0.0.1:34567';
const fixture = () => ({ origin, replies: [{ status:302, body:'fixture-redirect' }, { status:201, body:JSON.stringify({marker:'fixture-response',received:'x=one&x=two&marker=fixture-request'}) }],
  stopped:{state:'finalized'}, stats:{state:'finalized',observed:2,captured:2,persisted:2,unattributed:0,dropped:0,kernelDropped:0,parseFailed:0,passthrough:0},
  page:{total:2,items:[{transaction:{url:origin+'/redirect',method:'GET',statusCode:302}},{transaction:{url:origin+'/final?a=1&a=2',method:'POST',statusCode:201}}]} });

test('exact finalized fixture qualifies without reporting private identities or traffic', () => {
  const result=assessStandaloneFixture(fixture());assert.equal(result.passed,true);
  assert.equal(result.reason,'fixture_verified');assert.equal(JSON.stringify(result).includes(origin),false);
});
test('unattributed traffic remains a failure even when both origin replies succeed', () => {
  const value=fixture();Object.assign(value.stats,{captured:0,persisted:0,unattributed:2});value.page={total:0,items:[]};
  const result=assessStandaloneFixture(value);assert.equal(result.passed,false);assert.equal(result.reason,'unattributed_traffic');assert.equal(result.counts.unattributed,2);
});
test('wrong loopback port or duplicate rows cannot qualify', () => {
  const value=fixture();value.page.items[1].transaction.url='http://127.0.0.1:34568/final?a=1&a=2';
  assert.equal(assessStandaloneFixture(value).reason,'fixture_row_mismatch');
  value.page.items[1]=value.page.items[0];assert.equal(assessStandaloneFixture(value).reason,'fixture_row_mismatch');
});
test('wrong origin response, incomplete drain and invalid counters fail separately', () => {
  let value=fixture();value.replies[1].status=502;assert.equal(assessStandaloneFixture(value).reason,'origin_response_mismatch');
  value=fixture();value.stopped.state='stopping';assert.equal(assessStandaloneFixture(value).reason,'not_finalized');
  value=fixture();value.stats.persisted=1;assert.equal(assessStandaloneFixture(value).reason,'capture_counter_mismatch');
  value=fixture();delete value.stats.observed;assert.equal(assessStandaloneFixture(value).reason,'invalid_counters');
});
