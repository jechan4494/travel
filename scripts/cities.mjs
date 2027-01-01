// Makes supabase/migrations/202701020002_cities.sql from GeoNames cities15000.txt (CC BY 4.0).
// Usage: node scripts/cities.mjs <cities15000.txt> <out.sql>
import { readFileSync, writeFileSync } from 'node:fs';
const near = new Set(['KR', 'JP', 'TW', 'TH', 'VN']);
// Where GeoNames has no Korean name, or not the one people here use.
const names = { KR: { Seogwipo: '서귀포', Tongyeong: '통영', Muan: '무안', Buan: '부안', Kimje: '김제', Hayang: '하양', Munsan: '문산' },
  JP: { Naha: '나하', Nara: '나라', 'Nara-shi': '나라' }, US: { 'New York City': '뉴욕', 'San Francisco': '샌프란시스코' }, IT: { Florence: '피렌체' } };
const wrong = { '충무': '통영', '플로렌스': '피렌체' };
const rows = readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean).map(l => l.split('\t'));
function korean(r) {
  const own = names[r[8]]?.[r[1]];
  if (own) return own;
  const counts = new Map();
  for (const raw of r[3].split(',')) {
    let a = raw.trim();
    if (!/^[가-힣 ]+$/.test(a)) continue;
    a = a.replace(/(특별자치시|특별시|광역시)$/, '').replace(/ 시$/, '');
    if (['KR', 'JP', 'CN', 'TW'].includes(r[8]) && a.length >= 3) a = a.replace(/시$/, '');
    a = a.trim();
    if (a) counts.set(a, (counts.get(a) ?? 0) + 1);
  }
  const best = [...counts].sort((x, y) => y[1] - x[1])[0]?.[0];
  return best ? wrong[best] ?? best : null;
}
const keep = rows.filter(r => r[7] !== 'PPLX' && (+r[14] >= 100000 || r[7] === 'PPLC' || near.has(r[8]))
  // Neighbourhoods and villages listed as towns.
  && !(r[8] === 'KR' && (/-(dong|ri)$/.test(r[1]) || (+r[14] < 100000 && !korean(r)))))
  .sort((a, b) => a[8].localeCompare(b[8]) || b[14] - a[14] || a[0] - b[0]);
const q = s => s ? `'${s.replaceAll("'", "''")}'` : 'null';
const display = new Intl.DisplayNames('ko', { type: 'region' });
// As the app's own list of destinations writes it.
const countries = [...new Set(keep.map(r => r[8]))].map(c => `('${c}',${q(c === 'AU' ? '호주' : display.of(c))})`);
const values = keep.map(r => `(${r[0]},${q(r[1])},${q(korean(r))},'${r[8]}',${(+r[4]).toFixed(3)},${(+r[5]).toFixed(3)},${r[14]})`);
let out = `-- Cities for home towns, expedition distances and stamps (2027-01-02). Data only, after 202701020001_traveler.
-- Source: GeoNames cities15000 (https://www.geonames.org), CC BY 4.0: 100,000 people and up, capitals, and 15,000 and up
-- in KR, JP, TW, TH and VN. Made by scripts/cities.mjs. Running it again changes nothing.
begin;
insert into public.countries(code,ko) values
${countries.join(',')}
on conflict(code) do nothing;
`;
for (let i = 0; i < values.length; i += 500)
  out += `insert into public.cities(id,name,ko,country,lat,lng,population) values\n${values.slice(i, i + 500).join(',\n')}\non conflict(id) do nothing;\n`;
writeFileSync(process.argv[3], out + 'commit;\n');
const has = (ko, c) => keep.some(r => r[8] === c && korean(r) === ko);
const want = { JP: '도쿄 오사카 교토 후쿠오카 삿포로', TW: '타이베이 타이중 가오슝', TH: '방콕 치앙마이 푸껫', VN: '하노이 다낭 호찌민', SG: '싱가포르',
  KR: '서울 부산 제주 경주 통영 속초 강릉', US: '뉴욕 로스앤젤레스 샌프란시스코 호놀룰루', FR: '파리 니스', IT: '로마 밀라노 피렌체', GB: '런던', ES: '바르셀로나 마드리드', AU: '시드니 멜버른' };
const missing = Object.entries(want).flatMap(([c, l]) => l.split(' ').filter(n => !has(n, c)));
console.log(values.length, 'cities', countries.length, 'countries', out.length, 'chars; app destinations missing:', missing);
