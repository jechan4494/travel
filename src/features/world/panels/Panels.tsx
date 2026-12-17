import type { Panel } from '../game';
import { DexPanel } from './DexPanel';
import { HomePanel } from './HomePanel';
import { PartyPanel } from './PartyPanel';
import { PlacePanel } from './PlacePanel';
import { QuestEditor, QuestPanel } from './QuestPanel';
import { RecordForm } from './RecordForm';
import { ReplayPanel } from './ReplayPanel';

export function panelTitle(panel: Panel) {
  return {
    home: '🌏 탐험', place: '📍 장소', quests: '📜 퀘스트', 'quest-edit': '✨ 퀘스트 만들기', record: '✍️ 경험 기록',
    dex: '📖 도감', party: '👫 파티', replay: '🎬 여행 리플레이',
  }[panel.type];
}

export function Panels({ panel, ...live }: { panel: Panel; sharing: boolean; setSharing: (on: boolean) => void;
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
  }
}
