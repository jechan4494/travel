import http from 'k6/http';
import { check } from 'k6';
import exec from 'k6/execution';
import { Counter } from 'k6/metrics';

const allowed = Object.fromEntries([10, 50, 100, 500].map(vus =>
  [`vus${vus}`, new Counter(`quota_allowed_vus${vus}`)]));
const rejected = Object.fromEntries([10, 50, 100, 500].map(vus =>
  [`vus${vus}`, new Counter(`quota_denied_vus${vus}`)]));
const base = __ENV.SUPABASE_REST_URL;
const key = __ENV.SUPABASE_SERVICE_ROLE_KEY;
const users = {
  vus10: '00000000-0000-4000-8000-000000000011',
  vus50: '00000000-0000-4000-8000-000000000012',
  vus100: '00000000-0000-4000-8000-000000000013',
  vus500: '00000000-0000-4000-8000-000000000014',
};

export const options = {
  scenarios: Object.fromEntries([
    ['vus10', 10], ['vus50', 50], ['vus100', 100], ['vus500', 500],
  ].map(([name, vus]) => [name, {
    executor: 'per-vu-iterations', vus, iterations: 10, maxDuration: '2m',
  }])),
  thresholds: {
    http_req_failed: ['rate<0.01'],
    quota_allowed_vus10: ['count==25'], quota_allowed_vus50: ['count==25'],
    quota_allowed_vus100: ['count==25'], quota_allowed_vus500: ['count==25'],
    quota_denied_vus10: ['count==75'], quota_denied_vus50: ['count==475'],
    quota_denied_vus100: ['count==975'], quota_denied_vus500: ['count==4975'],
  },
};

export default function () {
  if (!base || !key || !/^http:\/\/127\.0\.0\.1:54321\/rest\/v1$/.test(base)) {
    throw new Error('Use only the local Supabase REST URL http://127.0.0.1:54321/rest/v1');
  }
  const user = users[exec.scenario.name];
  const response = http.post(`${base}/rpc/take_places_call`, JSON.stringify({
    p_operation: 'text_search', p_sku: 'text_search_pro', p_user_id: user,
    p_user_daily_limit: 25, p_global_daily_limit: 100000,
    p_global_monthly_limit: 100000, p_sku_free_limit: 100000,
    p_sku_monthly_limit: 100000, p_usd_per_1000: 32,
  }), { headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' } });
  const ok = check(response, { 'quota RPC responds 200': r => r.status === 200 });
  if (!ok) return;
  const result = response.json();
  check(result, { 'RPC returns an allow/deny decision': r => typeof r.allowed === 'boolean' });
  if (result.allowed) allowed[exec.scenario.name].add(1);
  else rejected[exec.scenario.name].add(1);
}
