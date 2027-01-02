import { cuisines } from '../places/words';
import type { Category, QuestType } from '../../types/adventure';

/** Offline-storage key for a mapped place's photo URL, filled when its information is fetched (src/features/places). */
export const photoKey = (osmRef: string) => 'place-photo-' + osmRef;

/** One-tap quests that fit the kind of place. */
export function suggestions(category: Category, kind: string | null): { name: string; type: QuestType }[] {
  const dish = kind?.split(' · ').find(k => Object.values(cuisines).some(c => c.ko === k));
  switch (category) {
    case 'food': return [{ name: dish ? `${dish} 먹고 별점 남기기` : '대표 메뉴 먹고 별점 남기기', type: 'food' },
      { name: '서로 다른 메뉴 시켜서 나눠 먹기', type: 'food' }, { name: '음식 나오면 사진 찍기', type: 'photo' }];
    case 'cafe': return [{ name: '시그니처 음료 마시기', type: 'food' }, { name: '디저트 하나 나눠 먹기', type: 'food' },
      { name: '창가 자리에서 쉬어가기', type: 'experience' }];
    case 'sight': return [{ name: '앞에서 함께 사진 찍기', type: 'photo' }, { name: '천천히 둘러보기', type: 'visit' },
      { name: '기념품이나 스탬프 찾기', type: 'shop' }];
    case 'shop': return [{ name: '서로 기념품 골라주기', type: 'shop' }, { name: '맞춤 아이템 하나 사기', type: 'shop' },
      { name: '구경하고 찜 목록 만들기', type: 'visit' }];
    case 'stay': return [{ name: '방에서 바깥 풍경 사진 찍기', type: 'photo' }, { name: '근처 편의점 야식 사 오기', type: 'shop' },
      { name: '묵을곳 주변 산책하기', type: 'experience' }];
    default: return [{ name: '들러보기', type: 'visit' }, { name: '함께 사진 한 장 남기기', type: 'photo' }];
  }
}
