import { signup, onboard } from './lib.mjs';
import { execSync } from 'node:child_process';
export default async d => {
  await signup(d, 'A');
  await onboard(d, 'A');
  const a = await d.user('A');
  await d.click(a, '지도로 가기', { exact: true });
  await d.wait(2000);
  // 1) the phone goes offline (roaming off / eSIM switch)
  await a.setOfflineMode(true);
  await d.wait(1500);
  await d.click(a, '퀘스트', { exact: true }).catch(() => {});
  await d.wait(1500);
  const off = await d.text(a);
  console.log('offline banner:', off.match(/오프라인이에요[^\n]*/)?.[0] ?? 'NONE');
  await d.shot(a, '15-A-offline');
  await a.setOfflineMode(false);
  await d.wait(4000);
  console.log('back online, banner gone:', !/오프라인이에요/.test(await d.text(a)));
  // 2) the API server is down (Render asleep / crashed): no endless spinner
  execSync(process.env.E2E_API_STOP ?? 'true');
  await d.go(a, '/');
  const t0 = Date.now();
  let msg = null;
  while (Date.now() - t0 < 30000 && !msg) { await d.wait(1000); msg = (await d.text(a)).match(/서버[^\n]*(못했어요|깨우는 중)[^\n]*/)?.[0]; }
  console.log('server down banner after', Date.now() - t0, 'ms:', msg ?? 'NONE');
  await d.shot(a, '15-A-server-down');
  execSync(process.env.E2E_API_START ?? 'true');
  const t1 = Date.now();
  while (Date.now() - t1 < 40000 && /서버[^\n]*(못했어요|깨우는 중)/.test(await d.text(a))) await d.wait(1000);
  console.log('recovered without reload after', Date.now() - t1, 'ms; banner gone:', !/서버[^\n]*(못했어요|깨우는 중)/.test(await d.text(a)));
  await d.shot(a, '15-A-recovered');
};
