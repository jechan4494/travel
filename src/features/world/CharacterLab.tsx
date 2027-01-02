import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { actions, clip, facings, missingArt, type Action, type Facing } from './character-anim';
import { characters } from '@/features/character/travel/assets';
import { characterIds } from '@/features/character/travel/appearance';
import { CharacterSprite } from './CharacterSprite';
import { Chip, P, Row, font, g } from './ui';

const actionLabel: Record<Action, string> = {
  idle: '대기', walk: '걷기', run: '달리기', jump: '점프', celebrate: '환호', eat: '먹기', photo: '사진', love: '하트', sleep: '휴식',
};
const facingLabel: Record<Facing, string> = { front: '정면', back: '후면', left: '왼쪽', right: '오른쪽' };
const sourceLabel = { sheet: '원본 프레임', mirrored: '좌우 반전', 'still+motion': '정지 + 보조 모션', 'other-character-pose': '대체 연출' };

/** Animation test bench: every action and facing for both characters, at map and large size. */
export default function CharacterLab() {
  const [action, setAction] = useState<Action>('walk');
  const [facing, setFacing] = useState<Facing>('right');
  const [scale, setScale] = useState(1);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: g.cream }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <Row>
          <Text accessibilityRole="header" style={{ fontFamily: font, fontSize: 24, color: g.ink, flex: 1 }}>캐릭터 애니메이션 테스트</Text>
          <Chip label="닫기" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />
        </Row>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24, backgroundColor: '#E9F1E1', borderRadius: 20,
          paddingVertical: 18, borderWidth: 2, borderColor: g.line }}>
          {(['boy', 'girl'] as const).map(who => <View key={who} style={{ alignItems: 'center', gap: 6 }}>
            <CharacterSprite who={who} action={action} facing={facing} scale={scale} />
            <P bold>{who === 'boy' ? '남자 기본 캐릭터' : '여자 기본 캐릭터'}</P>
            <P soft>{sourceLabel[clip(who, action, facing).source]}</P>
          </View>)}
        </View>
        <P soft>동작</P>
        <Row>{actions.map(a => <Chip key={a} label={actionLabel[a]} active={a === action} onPress={() => setAction(a)} />)}</Row>
        <P soft>방향</P>
        <Row>{facings.map(f => <Chip key={f} label={facingLabel[f]} active={f === facing} onPress={() => setFacing(f)} />)}</Row>
        <P soft>크기 (지도에서는 약 0.5배)</P>
        <Row>{[0.5, 0.75, 1, 1.5].map(s => <Chip key={s} label={s + '×'} active={s === scale} onPress={() => setScale(s)} />)}</Row>

        <Text style={{ fontFamily: font, fontSize: 18, color: g.ink }}>여행 캐릭터 40종</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {characterIds.flatMap(id => (['male', 'female'] as const).map(gender => <View key={id + gender} testID={`lab-${id}-${gender}`} style={{ alignItems: 'center', width: 84 }}>
            <CharacterSprite who="boy" look={{ base: 'travel', characterId: id, appearanceGender: gender }} action={action} facing={facing} scale={0.6} />
            <Text style={{ fontSize: 10, color: g.soft }}>{characters[id].name} {gender === 'male' ? '남' : '여'}</Text>
          </View>))}
        </View>

        <Text style={{ fontFamily: font, fontSize: 18, color: g.ink }}>전체 조합</Text>
        {actions.map(a => (
          <Pressable key={a} onPress={() => setAction(a)} style={{ backgroundColor: g.paper, borderRadius: 16, padding: 10,
            borderWidth: 1.5, borderColor: a === action ? g.butter : g.line, gap: 4 }}>
            <P bold>{actionLabel[a]}</P>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {facings.map(f => (['boy', 'girl'] as const).map(who => (
                <View key={f + who} style={{ alignItems: 'center', width: 80 }}>
                  <CharacterSprite who={who} action={a} facing={f} scale={0.55} shadow={false} />
                  <Text style={{ fontSize: 10, color: g.soft }}>{facingLabel[f]} · {sourceLabel[clip(who, a, f).source]}</Text>
                </View>
              )))}
            </View>
          </Pressable>
        ))}

        <Text style={{ fontFamily: font, fontSize: 18, color: g.ink }}>추가로 그리면 좋은 이미지</Text>
        {missingArt.map(m => <View key={m.what + m.who} style={{ backgroundColor: g.butterSoft, borderRadius: 12, padding: 10 }}>
          <P bold>{m.who === 'both' ? '두 캐릭터' : m.who === 'boy' ? '남자 기본 캐릭터' : '여자 기본 캐릭터'} · {m.what}</P>
          <P soft>지금은: {m.now}</P>
        </View>)}
      </ScrollView>
    </SafeAreaView>
  );
}
