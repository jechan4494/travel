import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { PhotoView } from '@/features/collection/Photos';
import { member, placeName } from '@/types/adventure';
import { byDay } from '../dex';
import { useGame } from '../game';
import { Btn, Card, P, Row, font, g } from '../ui';

const kindEmoji = { food: '🍜', sight: '🏯', shop: '🛍️', other: '✏️' } as const;

/** 추억: the couple's diary, one page per day, with photos and a way into the replay. */
export function MemoriesPanel() {
  const game = useGame();
  if (!game.ready) return <P soft>여행을 선택하면 추억이 여기에 쌓여요.</P>;
  const { data } = game.ready;
  const days = byDay(data.experiences);
  const loose = data.photos.filter(p => !p.experience_id && !p.cover);
  return <>
    <Row>
      <Btn tone="lilac" label="🎬 여행 리플레이" onPress={() => game.open({ type: 'replay' })} />
      <Btn tone="plain" label="📒 전체 앨범 · 일기" onPress={() => router.push('/journal')} />
    </Row>
    {!days.length && <Card tone="pink">
      <P bold>아직 남긴 추억이 없어요</P>
      <P soft>장소에 도착해서 ✍️ 경험 기록을 남기면 날짜별 일기로 모여요.</P>
    </Card>}
    {days.map(({ day, records }) => (
      <View key={day} style={{ gap: 8 }}>
        <Text style={{ fontFamily: font, fontSize: 18, color: g.ink }}>📅 {day.slice(5).replace('-', '월 ')}일</Text>
        {records.map(r => {
          const photos = data.photos.filter(p => p.experience_id === r.id);
          return <Card key={r.id} tone={r.together ? 'pink' : 'plain'}>
            <P bold>{kindEmoji[r.kind]} {r.title ?? (r.saved_id ? placeName(data, r.saved_id) : '기록')}
              {r.rating ? '  ' + '★'.repeat(r.rating) : ''}</P>
            {r.saved_id && r.title && <P soft>📍 {placeName(data, r.saved_id)}</P>}
            {!!r.body && <P>{r.body}</P>}
            {photos.length > 0 && <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
              {photos.map(p => <PhotoView key={p.id} photo={p} thumb />)}
            </ScrollView>}
            <Row>
              <P soft>{r.together ? '👫 함께' : '🙋 ' + member(data, r.user_id)} · {new Date(r.visited_at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</P>
              <Btn small tone="plain" label="열기" onPress={() => game.open({ type: 'record', existing: r })} />
            </Row>
          </Card>;
        })}
      </View>
    ))}
    {loose.length > 0 && <View style={{ gap: 8 }}>
      <Text style={{ fontFamily: font, fontSize: 18, color: g.ink }}>📷 그 밖의 사진</Text>
      <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
        {loose.map(p => <PhotoView key={p.id} photo={p} thumb />)}
      </ScrollView>
    </View>}
  </>;
}
