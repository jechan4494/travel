// Written by scripts/characters/import_pack.py from the asset pack; do not edit by hand.
import type { CharacterId, Gender } from './motions';

export type Variant = { /** Pose atlas: a row per direction, a column per pose. */ atlas: number; portrait: number; /** Where the head starts in the front idle cell. */ top: number };
export const characters: Record<CharacterId, { name: string; concept: string; defaultGender: Gender; variants: Record<Gender, Variant> }> = {
  luka: { name: '루카', concept: '지도 탐험가', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/luka-male.webp'), portrait: require('../../../../assets/characters/travel/luka-male-portrait.webp'), top: 25 },
    female: { atlas: require('../../../../assets/characters/travel/luka-female.webp'), portrait: require('../../../../assets/characters/travel/luka-female-portrait.webp'), top: 25 },
  } },
  momo: { name: '모모', concept: '사진 여행자', defaultGender: 'female', variants: {
    male: { atlas: require('../../../../assets/characters/travel/momo-male.webp'), portrait: require('../../../../assets/characters/travel/momo-male-portrait.webp'), top: 25 },
    female: { atlas: require('../../../../assets/characters/travel/momo-female.webp'), portrait: require('../../../../assets/characters/travel/momo-female-portrait.webp'), top: 25 },
  } },
  noa: { name: '노아', concept: '자유로운 방랑자', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/noa-male.webp'), portrait: require('../../../../assets/characters/travel/noa-male-portrait.webp'), top: 29 },
    female: { atlas: require('../../../../assets/characters/travel/noa-female.webp'), portrait: require('../../../../assets/characters/travel/noa-female-portrait.webp'), top: 26 },
  } },
  rat: { name: '토리', concept: '쥐 여행자', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/rat-male.webp'), portrait: require('../../../../assets/characters/travel/rat-male-portrait.webp'), top: 25 },
    female: { atlas: require('../../../../assets/characters/travel/rat-female.webp'), portrait: require('../../../../assets/characters/travel/rat-female-portrait.webp'), top: 26 },
  } },
  ox: { name: '우디', concept: '소 여행자', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/ox-male.webp'), portrait: require('../../../../assets/characters/travel/ox-male-portrait.webp'), top: 26 },
    female: { atlas: require('../../../../assets/characters/travel/ox-female.webp'), portrait: require('../../../../assets/characters/travel/ox-female-portrait.webp'), top: 26 },
  } },
  tiger: { name: '호야', concept: '호랑이 여행자', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/tiger-male.webp'), portrait: require('../../../../assets/characters/travel/tiger-male-portrait.webp'), top: 24 },
    female: { atlas: require('../../../../assets/characters/travel/tiger-female.webp'), portrait: require('../../../../assets/characters/travel/tiger-female-portrait.webp'), top: 26 },
  } },
  coco: { name: '코코', concept: '토끼 여행자', defaultGender: 'female', variants: {
    male: { atlas: require('../../../../assets/characters/travel/coco-male.webp'), portrait: require('../../../../assets/characters/travel/coco-male-portrait.webp'), top: 24 },
    female: { atlas: require('../../../../assets/characters/travel/coco-female.webp'), portrait: require('../../../../assets/characters/travel/coco-female-portrait.webp'), top: 23 },
  } },
  draco: { name: '드라코', concept: '용 여행자', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/draco-male.webp'), portrait: require('../../../../assets/characters/travel/draco-male-portrait.webp'), top: 24 },
    female: { atlas: require('../../../../assets/characters/travel/draco-female.webp'), portrait: require('../../../../assets/characters/travel/draco-female-portrait.webp'), top: 24 },
  } },
  snake: { name: '미로', concept: '뱀 여행자', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/snake-male.webp'), portrait: require('../../../../assets/characters/travel/snake-male-portrait.webp'), top: 26 },
    female: { atlas: require('../../../../assets/characters/travel/snake-female.webp'), portrait: require('../../../../assets/characters/travel/snake-female-portrait.webp'), top: 27 },
  } },
  horse: { name: '마루', concept: '말 여행자', defaultGender: 'female', variants: {
    male: { atlas: require('../../../../assets/characters/travel/horse-male.webp'), portrait: require('../../../../assets/characters/travel/horse-male-portrait.webp'), top: 25 },
    female: { atlas: require('../../../../assets/characters/travel/horse-female.webp'), portrait: require('../../../../assets/characters/travel/horse-female-portrait.webp'), top: 25 },
  } },
  sheep: { name: '몽실', concept: '양 여행자', defaultGender: 'female', variants: {
    male: { atlas: require('../../../../assets/characters/travel/sheep-male.webp'), portrait: require('../../../../assets/characters/travel/sheep-male-portrait.webp'), top: 25 },
    female: { atlas: require('../../../../assets/characters/travel/sheep-female.webp'), portrait: require('../../../../assets/characters/travel/sheep-female-portrait.webp'), top: 30 },
  } },
  monkey: { name: '몽키', concept: '원숭이 여행자', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/monkey-male.webp'), portrait: require('../../../../assets/characters/travel/monkey-male-portrait.webp'), top: 27 },
    female: { atlas: require('../../../../assets/characters/travel/monkey-female.webp'), portrait: require('../../../../assets/characters/travel/monkey-female-portrait.webp'), top: 26 },
  } },
  rooster: { name: '꼬꼬', concept: '닭 여행자', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/rooster-male.webp'), portrait: require('../../../../assets/characters/travel/rooster-male-portrait.webp'), top: 25 },
    female: { atlas: require('../../../../assets/characters/travel/rooster-female.webp'), portrait: require('../../../../assets/characters/travel/rooster-female-portrait.webp'), top: 24 },
  } },
  dog: { name: '뭉치', concept: '개 여행자', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/dog-male.webp'), portrait: require('../../../../assets/characters/travel/dog-male-portrait.webp'), top: 30 },
    female: { atlas: require('../../../../assets/characters/travel/dog-female.webp'), portrait: require('../../../../assets/characters/travel/dog-female-portrait.webp'), top: 28 },
  } },
  pig: { name: '피코', concept: '돼지 여행자', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/pig-male.webp'), portrait: require('../../../../assets/characters/travel/pig-male-portrait.webp'), top: 27 },
    female: { atlas: require('../../../../assets/characters/travel/pig-female.webp'), portrait: require('../../../../assets/characters/travel/pig-female-portrait.webp'), top: 29 },
  } },
  popo: { name: '포포', concept: '북극여우 여행자', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/popo-male.webp'), portrait: require('../../../../assets/characters/travel/popo-male-portrait.webp'), top: 24 },
    female: { atlas: require('../../../../assets/characters/travel/popo-female.webp'), portrait: require('../../../../assets/characters/travel/popo-female-portrait.webp'), top: 26 },
  } },
  pin: { name: '핀', concept: '펭귄 모험가', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/pin-male.webp'), portrait: require('../../../../assets/characters/travel/pin-male-portrait.webp'), top: 25 },
    female: { atlas: require('../../../../assets/characters/travel/pin-female.webp'), portrait: require('../../../../assets/characters/travel/pin-female-portrait.webp'), top: 26 },
  } },
  bami: { name: '밤이', concept: '곰 배낭여행자', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/bami-male.webp'), portrait: require('../../../../assets/characters/travel/bami-male-portrait.webp'), top: 27 },
    female: { atlas: require('../../../../assets/characters/travel/bami-female.webp'), portrait: require('../../../../assets/characters/travel/bami-female-portrait.webp'), top: 28 },
  } },
  lulu: { name: '루루', concept: '별빛 유령', defaultGender: 'male', variants: {
    male: { atlas: require('../../../../assets/characters/travel/lulu-male.webp'), portrait: require('../../../../assets/characters/travel/lulu-male-portrait.webp'), top: 27 },
    female: { atlas: require('../../../../assets/characters/travel/lulu-female.webp'), portrait: require('../../../../assets/characters/travel/lulu-female-portrait.webp'), top: 25 },
  } },
  moru: { name: '모루', concept: '버섯 요정', defaultGender: 'female', variants: {
    male: { atlas: require('../../../../assets/characters/travel/moru-male.webp'), portrait: require('../../../../assets/characters/travel/moru-male-portrait.webp'), top: 25 },
    female: { atlas: require('../../../../assets/characters/travel/moru-female.webp'), portrait: require('../../../../assets/characters/travel/moru-female-portrait.webp'), top: 24 },
  } },
};
