import { signup, people, expect } from './lib.mjs';
export default async d => {
  const jpg = new URL('../face.jpg', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
  const a = await signup(d, 'A');
  await a.screenshot({ path: jpg, type: 'jpeg', quality: 70, clip: { x: 0, y: 0, width: 300, height: 300 } });
  await d.type(a, '닉네임', people.A.name);
  const [chooser] = await Promise.all([a.waitForFileChooser({ timeout: 15000 }), d.click(a, '사진 선택', { exact: true })]);
  await chooser.accept([jpg]);
  await d.wait(4000);
  await d.shot(a, '14-A-photo');
  const me = await a.evaluate(async () => {
    const t = JSON.parse(localStorage.getItem('sb-127-auth-token')).access_token;
    return (await fetch('http://127.0.0.1:8100/v1/me', { headers: { Authorization: 'Bearer ' + t } })).json();
  });
  expect(!!me.photo_path, 'A\'s profile photo is saved', me.photo_path);
  console.log('A photo_path', me.photo_path, 'screen:', (await d.text(a)).match(/프로필 사진[\s\S]{0,60}/)?.[0].replace(/\n/g, ' | '));
  const sign = (p, path) => p.evaluate(async path => {
    const t = JSON.parse(localStorage.getItem('sb-127-auth-token')).access_token;
    const r = await fetch('http://127.0.0.1:54400/storage/v1/object/sign/avatars/' + path, { method: 'POST',
      headers: { Authorization: 'Bearer ' + t, apikey: 'sb_publishable_local_e2e', 'content-type': 'application/json' }, body: '{"expiresIn":60}' });
    return r.status;
  }, path);
  const c = await signup(d, 'C');
  const cSign = await sign(c, me.photo_path);
  expect(cSign >= 400, 'a stranger cannot open A\'s photo', cSign);
  // C tries to upload into A's folder
  const up = await c.evaluate(async path => {
    const t = JSON.parse(localStorage.getItem('sb-127-auth-token')).access_token;
    const r = await fetch('http://127.0.0.1:54400/storage/v1/object/avatars/' + path, { method: 'POST',
      headers: { Authorization: 'Bearer ' + t, apikey: 'sb_publishable_local_e2e', 'content-type': 'image/jpeg' }, body: new Uint8Array([1, 2, 3]) });
    return r.status;
  }, me.photo_path.split('/')[0] + '/evil.jpg');
  expect(up >= 400, 'a stranger cannot upload into A\'s folder', up);
  // remove photo
  await d.click(a, '삭제', { exact: true });
  await d.wait(2500);
  const after = await a.evaluate(async () => {
    const t = JSON.parse(localStorage.getItem('sb-127-auth-token')).access_token;
    return (await fetch('http://127.0.0.1:8100/v1/me', { headers: { Authorization: 'Bearer ' + t } })).json();
  });
  expect(!after.photo_path, 'the photo is removed from the profile', after.photo_path);
  const oldSign = await sign(a, me.photo_path);
  expect(oldSign >= 400, 'the deleted file can no longer be opened', oldSign);
  await d.shot(a, '14-A-photo-removed');
};
