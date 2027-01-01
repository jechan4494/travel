import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { color, spacing, type } from '@/theme/tokens';
import { Btn, Card, Fold, Item, P, Section } from '@/features/world/ui';
import { useTraveler, type City } from './api';
import { HomePicker } from './HomePicker';
import { Banner } from './Badge';

const albums = [{ tab: 'passport', icon: 'stamp', title: '여행자 여권', hint: '다녀온 도시와 나라의 스탬프' }, { tab: 'map', icon: 'map', title: '탐험 지도', hint: '세계 지도에 남은 내 발자취' },
  { tab: 'titles', icon: 'trophy', title: '칭호와 업적', hint: '조건과 진행률 보기' }, { tab: 'looks', icon: 'shirt', title: '카드 꾸미기', hint: '레벨로 얻은 배경, 테두리, 엠블럼' }];

/** 여행자 카드: my level and rank, how far to the next, where I live (only I see it), and what I earned lately. */
export function TravelerCard() {
  const t = useTraveler().data;
  if (!t) return null;
  const stats = [['원정', `${t.expeditions}회`], ['도시', `${t.cities}곳`], ['나라', `${t.countries}곳`], ['원정 거리', `${t.km.toLocaleString('ko-KR')}km`]];
  return <Section title="여행자 레벨">
    <Banner t={t} />
    <Card>
      {!!t.next_unlock && <P bold>{`다음 해금: Lv.${t.next_unlock.level} ${t.next_unlock.name}`}</P>}
      {!!t.next_rank && <P soft>{`Lv.${t.next_rank_level}에 ‘${t.next_rank}’ 등급이 돼요.`}</P>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
        {stats.map(([label, value]) => <View key={label} style={{ flexGrow: 1 }}>
          <Text style={{ color: color.muted, ...type.caption }}>{label}</Text><Text style={{ color: color.text, ...type.body, fontWeight: '800' }}>{value}</Text></View>)}
      </View>
      <P soft>{`누적 ${t.xp.toLocaleString('ko-KR')} XP`}</P>
      <P soft>원정 거리는 사는 도시에서 가장 먼 방문지까지의 편도 직선거리를 더한 값이에요.</P>
      {t.recent.length > 0 && <Fold title="최근에 받은 경험치">
        {t.recent.map((r, i) => <View key={i} style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}><P soft>{[r.expedition, r.label].filter(Boolean).join(' · ')}</P></View>
          <Text style={{ color: color.accentInk, ...type.label, fontWeight: '800' }}>{r.delta > 0 ? '+' : ''}{r.delta}</Text></View>)}
      </Fold>}
    </Card>
    {t.style && <Card>
      {!!t.fresh?.length && <P bold>{`새로 얻은 것: ${t.fresh.map(x => x.name).join(', ')}`}</P>}
      {albums.map(a => <Item key={a.tab} icon={a.icon} title={a.title} hint={a.hint} onPress={() => router.push({ pathname: '/collection', params: { tab: a.tab } })} />)}
    </Card>}
    <HomeTown home={t.home} />
    <Item icon="sparkle" title="여행자 가이드" hint="경험치, 퀘스트, 레벨이 궁금할 때" onPress={() => router.push('/guide')} />
  </Section>;
}

function HomeTown({ home }: { home: (City & { change_after: string }) | null }) {
  const [open, setOpen] = useState(false);
  const [now] = useState(() => Date.now());
  const wait = home && Date.parse(home.change_after) > now ? new Date(home.change_after).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }) : null;
  return <Card>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Icon name="bed" size={18} color={color.primaryInk} active />
      <View style={{ flex: 1 }}><P bold>{home ? `${home.country} ${home.name}` : '사는 도시를 알려 주세요'}</P></View>
      {!wait && !open && <Btn small tone="plain" label={home ? '바꾸기' : '정하기'} onPress={() => setOpen(true)} />}
    </View>
    <P soft>{wait ? `나에게만 보여요. ${wait}부터 바꿀 수 있어요.` : '원정 거리를 재는 데만 쓰고 나에게만 보여요. 주소는 묻지 않아요.'}</P>
    {open && <HomePicker onDone={() => setOpen(false)} />}
  </Card>;
}
