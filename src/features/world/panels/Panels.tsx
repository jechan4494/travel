import Animated, { FadeInDown } from 'react-native-reanimated';
import type { Panel } from '../game';
import { DexPanel } from './DexPanel';
import { HomePanel } from './HomePanel';
import { InventoryPanel } from './InventoryPanel';
import { MemoriesPanel } from './MemoriesPanel';
import { PartyPanel } from './PartyPanel';
import { PlacePanel } from './PlacePanel';
import { QuestEditor, QuestPanel } from './QuestPanel';
import { RecordForm } from './RecordForm';
import { ReplayPanel } from './ReplayPanel';

export function panelTitle(panel: Panel) {
  return {
    home: '🌏 탐험', place: '📍 장소', quests: '📜 퀘스트', 'quest-edit': '✨ 퀘스트 만들기', record: '✍️ 경험 기록',
    dex: '📖 도감', party: '👫 파티', replay: '🎬 여행 리플레이', memories: '📸 추억 앨범', inventory: '🎒 가방',
  }[panel.type];
}

/** Each panel slides up softly when the player switches, instead of a screen change. */
export function Panels(props: Parameters<typeof PanelBody>[0]) {
  const { panel } = props;
  const key = panel.type + ('saved' in panel ? panel.saved ?? '' : '') + ('picked' in panel ? panel.picked?.lat ?? '' : '');
  return <Animated.View key={key} entering={FadeInDown.duration(240)} style={{ gap: 12 }}><PanelBody {...props} /></Animated.View>;
}

function PanelBody({ panel, ...live }: { panel: Panel; sharing: boolean; setSharing: (on: boolean) => void;
  gpsOn: boolean; setGpsOn: (on: boolean) => void; partners: string[] }) {
  switch (panel.type) {
    case 'home': return <HomePanel />;
    case 'place': return <PlacePanel key={(panel.saved ?? '') + (panel.picked?.lat ?? '')} {...panel} />;
    case 'quests': return <QuestPanel />;
    case 'quest-edit': return <QuestEditor key={panel.quest?.id ?? 'new'} quest={panel.quest} saved={panel.saved} />;
    case 'record': return <RecordForm key={panel.existing?.id ?? 'new' + (panel.quest?.id ?? '')} {...panel} />;
    case 'dex': return <DexPanel />;
    case 'party': return <PartyPanel {...live} />;
    case 'replay': return <ReplayPanel />;
    case 'memories': return <MemoriesPanel />;
    case 'inventory': return <InventoryPanel />;
  }
}
