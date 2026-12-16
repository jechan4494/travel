export type Draft = {
  name: string;
  country: string;
  city: string;
  start_date: string;
  end_date: string;
  timezone: string;
};
export type Trip = Draft & { id: string; owner_id: string; revision: number };

export function validDate(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(value);
}

export function localDate(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')].join('-');
}

export function validate(draft: Draft, today = localDate()) {
  for (const value of [draft.name, draft.country, draft.city]) {
    if (!value.trim() || value.trim().length > 80) return '여행명, 국가, 도시를 각각 1~80자로 입력하세요.';
  }
  if (!validDate(draft.start_date) || !validDate(draft.end_date)) return '실제 날짜를 YYYY-MM-DD로 입력하세요.';
  if (draft.start_date < today) return '여행 시작일은 오늘 또는 이후 날짜로 선택하세요.';
  if (draft.start_date > draft.end_date) return '종료일은 시작일보다 빠를 수 없어요.';
  try {
    if (!/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/.test(draft.timezone)) throw Error();
    new Intl.DateTimeFormat('en', { timeZone: draft.timezone });
  } catch {
    return '올바른 IANA 시간대를 입력하세요.';
  }
  return null;
}

export function status(trip: Draft, now = new Date()) {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en', {
      timeZone: trip.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(now);
  } catch (error) {
    if (error instanceof RangeError) return '시간대 확인 필요';
    throw error;
  }
  const today = ['year', 'month', 'day'].map((key) => parts.find(p => p.type === key)?.value).join('-');
  return today < trip.start_date ? '예정' : today > trip.end_date ? '종료' : '진행 중';
}
