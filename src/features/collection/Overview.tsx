import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Action, Field } from '@/components/Controls';
import { Board, Card, Copy, Row } from '@/components/Adventure';
import { useAdventure, type Ready } from '@/features/trips/useAdventure';
import { status } from '@/features/trips/model';
import { Summary } from '@/features/gamification/Summary';
import { titleOf } from '@/constants/navigation';
import { member, placeName } from '@/types/adventure';
import { PhotoButton, PhotoView } from './Photos';

const labels: Record<string, string> = {
  join: '여행 참여', invite: '초대 발급', remove_member: '멤버 제외', nickname: '별명 변경',
  options: '여행 설정', place: '장소 변경', visit: '체크인', quest_create: '퀘스트 등록',
  quest_edit: '퀘스트 편집', quest_delete: '퀘스트 삭제', quest_status: '퀘스트 상태 변경',
  schedule: '일정 추가', reorder: '순서 변경', item_done: '일정 상태 변경', stop: '일정 방문 상태', item_delete: '일정 삭제',
  note: '일기 작성', note_delete: '일기 삭제', photo: '사진 등록', expense: '지출 기록', expense_delete: '지출 삭제',
};
export default function Overview() {
  const state = useAdventure();
  return <Board title={titleOf('journal')} state={state}>{ready => <Journal state={ready} />}</Board>;
}

function Journal({ state }: { state: Ready }) {
  const { data, trip, id, busy, act } = state;
  const { section: opened } = useLocalSearchParams<{ section?: string }>();
  const [body, setBody] = useState('');
  const [section, choose] = useState(opened && ['방문', '일기', '사진', '활동'].includes(opened) ? opened : '방문');
  const [limit, more] = useState(10);
  const stamp = (entry: { user_id: string; created_at: string }) => {
    const prefix = member(data, entry.user_id) + ' · ';
    try { return prefix + new Date(entry.created_at).toLocaleString('ko-KR', { timeZone: trip.timezone }); }
    catch { return prefix + entry.created_at; }
  };
  const count = section === '방문' ? data.visits.length : section === '일기' ? data.notes.length
    : section === '사진' ? data.photos.length : data.activity.length;
  return <>
    <Card>
      <Copy title>{status(trip) === '종료' ? '여행 결산' : '여행 기록'}</Copy>
      <Summary data={data} />
      <Copy>{data.photos.length}장 · 일기 {data.notes.length}편 · 총 {data.expenses.reduce((sum, e) => sum + e.krw, 0).toLocaleString('ko-KR')}원</Copy>
      <Copy gold>{data.badges.length ? '✦ ' + data.badges.join('   ✦ ') : '아직 획득한 배지가 없어요.'}</Copy>
      {trip.owner_id === id && <PhotoButton state={state} cover />}
    </Card>
    <Row>{['방문', '일기', '사진', '활동'].map(s => <Action key={s} title={s}
      secondary={section !== s} onPress={() => { choose(s); more(10); }} />)}</Row>
    {section === '일기' && <Card>
      <Field label="멤버에게 공유할 여행 일기" value={body} maxLength={5000} multiline onChangeText={setBody} />
      <Action title="일기 저장" disabled={busy || !body.trim()} onPress={async () => {
        if (await act('note', { body })) setBody('');
      }} />
    </Card>}
    {section === '사진' && <PhotoButton state={state} />}
    {!count && <Copy>아직 {section} 기록이 없어요.</Copy>}
    {section === '방문' && data.visits.slice(0, limit).map(v => <Card key={v.id}>
      <Copy title>{placeName(data, v.saved_id)}</Copy>
      <Copy gold>{v.manual ? '수동' : 'GPS'} · {stamp(v)}</Copy>
      {!!v.memo && <Copy>{v.memo}</Copy>}
      <PhotoButton state={state} saved={v.saved_id} />
    </Card>)}
    {section === '일기' && data.notes.slice(0, limit).map(n => <Card key={n.id}>
      <Copy gold>{stamp(n)}</Copy><Copy>{n.body}</Copy>
      {(n.user_id === id || trip.owner_id === id) &&
        <Action secondary title="일기 삭제" disabled={busy} onPress={() => act('note_delete', { id: n.id })} />}
    </Card>)}
    {section === '사진' && data.photos.slice(0, limit).map(p => <Card key={p.id}>
      <PhotoView photo={p} /><Copy>{stamp(p)}</Copy>
      {!!p.saved_id && <Copy>{placeName(data, p.saved_id)}</Copy>}
    </Card>)}
    {section === '활동' && data.activity.slice(0, limit).map(a => <Card key={a.id}>
      <Copy gold>{labels[a.action] ?? a.action}</Copy><Copy>{stamp(a)}</Copy>
    </Card>)}
    {limit < count && <Action secondary title="더 보기" onPress={() => more(limit + 10)} />}
  </>;
}
