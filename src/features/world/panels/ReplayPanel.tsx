import { useEffect, useRef, useState } from 'react';
import { timeline, type Stop } from '../dex';
import { useGame } from '../game';
import { straight, type LngLat } from '../motion';
import { categories } from '../places';
import { Btn, Card, P, Row } from '../ui';

/** Replays the whole trip: the party walks from stop to stop in the order things happened. */
export function ReplayPanel() {
  const game = useGame();
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const cancelled = useRef(false);
  const wake = useRef<(() => void) | null>(null);
  const stops = game.ready ? timeline(game.ready.data) : [];
  useEffect(() => () => { cancelled.current = true; game.stage.stop(); wake.current?.(); }, [game.stage]);

  async function play() {
    if (stops.length < 2) return;
    cancelled.current = false;
    setPlaying(true);
    const ids = game.stage.frame().actors.map(a => a.id);
    const at = (s: Stop): LngLat => [s.place.lng, s.place.lat];
    game.stage.place(ids, at(stops[0]!));
    game.focus(at(stops[0]!), 16);
    setIndex(0);
    await new Promise(r => setTimeout(r, 1500));
    for (let i = 1; i < stops.length && !cancelled.current; i++) {
      await new Promise<void>(resolve => {
        wake.current = resolve;
        game.stage.travel(ids, straight(at(stops[i - 1]!), at(stops[i]!), 30), resolve);
      });
      if (cancelled.current) break;
      setIndex(i);
    }
    setPlaying(false);
  }

  if (!game.ready) return <P soft>여행을 선택하면 리플레이를 볼 수 있어요.</P>;
  if (stops.length < 2) return <P soft>방문하거나 기록한 장소가 2곳 이상 생기면 여행 전체를 다시 걸어볼 수 있어요.</P>;
  const stop = stops[index];
  return <>
    <P soft>{stops.length}곳 · {stops[0]!.at.slice(0, 10)} ~ {stops[stops.length - 1]!.at.slice(0, 10)}</P>
    {stop && <Card tone="butter">
      <P bold>{index + 1}. {categories[stop.place.category].emoji} {stop.place.label || stop.place.name}</P>
      <P soft>{new Date(stop.at).toLocaleString('ko-KR')}</P>
      {stop.records.map(r => <P key={r.id}>{r.title ? '· ' + r.title : ''}{r.rating ? ' ' + '★'.repeat(r.rating) : ''}{r.body ? ' — ' + r.body : ''}</P>)}
    </Card>}
    <Row>
      <Btn grow tone="lilac" label={playing ? '재생 중…' : index >= 0 ? '🎬 처음부터 다시' : '🎬 리플레이 시작'} disabled={playing} onPress={play} />
      {playing && <Btn tone="plain" label="⏹ 멈춤" onPress={() => { cancelled.current = true; game.stage.stop(); wake.current?.(); setPlaying(false); }} />}
    </Row>
    {stops.map((s, i) => <P key={s.place.id + s.at} soft={i !== index}>{i === index ? '▶ ' : ''}{i + 1}. {s.place.label || s.place.name} · {s.at.slice(5, 16).replace('T', ' ')}</P>)}
  </>;
}
