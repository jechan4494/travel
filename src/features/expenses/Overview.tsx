import { useState } from 'react';
import { Alert } from 'react-native';
import { Board, Card, Copy } from '@/components/Adventure';
import { Action, Field } from '@/components/Controls';
import { tabs } from '@/constants/navigation';
import { useAdventure, type Ready } from '@/features/trips/useAdventure';
import { member } from '@/types/adventure';
import { settle } from './settle';

const won = (n: number) => n.toLocaleString('ko-KR') + '원';

export default function Overview() {
  const state = useAdventure();
  return <Board tab={tabs[3]} state={state}>{ready => <Ledger state={ready} />}</Board>;
}

function Ledger({ state: { data, id, trip, busy, act } }: { state: Ready }) {
  const [budget, setBudget] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('KRW');
  const [rate, setRate] = useState('1');
  const [category, setCategory] = useState('');
  const owner = trip.owner_id === id;
  const total = data.expenses.reduce((sum, e) => sum + e.krw, 0);
  const transfers = settle(data.expenses);
  const valid = /^[A-Z]{3}$/.test(currency) && category.trim() &&
    /^\d+(\.\d{1,3})?$/.test(amount) && /^\d+(\.\d{1,6})?$/.test(rate) &&
    +amount * +rate >= 0.5 && +amount * +rate <= 1e12;
  return <>
    <Card>
      <Copy gold>공동 지출</Copy><Copy title>{won(total)}</Copy>
      <Copy>{data.budget ? '예산 ' + won(data.budget) + ' · ' + Math.round(100 * total / data.budget) + '% 사용' : '예산 미설정'}</Copy>
      {owner && <>
        <Field label="여행 예산 (원)" value={budget} onChangeText={setBudget} keyboardType="number-pad" />
        <Action title="예산 설정" secondary disabled={busy || !/^\d+$/.test(budget) || +budget > 1e12}
          onPress={() => act('options', { budget: +budget })} />
      </>}
    </Card>
    <Card>
      <Copy title>내가 결제한 지출</Copy>
      <Field label="카테고리" maxLength={40} value={category} onChangeText={setCategory} />
      <Field label="통화 코드" value={currency} maxLength={3} onChangeText={s => {
        setCurrency(s.toUpperCase()); setRate(s.toUpperCase() === 'KRW' ? '1' : '');
      }} />
      <Field label="현지 금액" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
      <Field label="통화 1단위당 원화 환율" editable={currency !== 'KRW'} value={rate}
        onChangeText={setRate} keyboardType="decimal-pad" />
      <Copy>등록 시점의 멤버 {data.members.length}명이 균등 분담합니다.</Copy>
      <Action title="지출 등록" disabled={busy || !valid} onPress={async () => {
        if (await act('expense', { category, currency, amount, rate })) { setAmount(''); setCategory(''); }
      }} />
    </Card>
    <Card><Copy title>정산할 금액</Copy>
      {!transfers.length && <Copy>주고받을 금액이 없어요.</Copy>}
      {transfers.map(t => <Copy key={t.from + t.to}>{member(data, t.from)} → {member(data, t.to)} · {won(t.amount)}</Copy>)}
    </Card>
    {data.expenses.map(e => <Card key={e.id}>
      <Copy gold>{e.category} · {member(data, e.user_id)}</Copy>
      <Copy title>{won(e.krw)}</Copy><Copy>{e.amount} {e.currency} × {e.rate}원</Copy>
      {(owner || e.user_id === id) && <Action secondary title="지출 삭제" disabled={busy}
        onPress={() => Alert.alert('지출 삭제', won(e.krw), [{ text: '취소' },
          { text: '삭제', style: 'destructive', onPress: () => void act('expense_delete', { id: e.id }) }])} />}
    </Card>)}
  </>;
}
