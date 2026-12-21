import type { DiaryReadingInput } from './diary-transfer';

type DailyCardSnapshot = {
  today: { key: string; timeZone: string };
  observedAt?: string;
  card: { key: string; name: string; reversed: boolean };
  reading: {
    meaning: string;
    keyword: string;
    coreMeaning: string;
    lifeQuestion: string;
    counsel: string;
    ritual: string;
  };
};

export function dailyCardForDiary(daily: DailyCardSnapshot, locale: string): DiaryReadingInput {
  const en = locale === 'en';
  const { key, timeZone } = daily.today;
  const { card, reading } = daily;
  const label = en ? 'Card of the Day' : 'Carta do Dia';
  // The server snapshot describes the day the card was shown, not when the
  // visitor later confirms the save. The fallback preserves the calendar date.
  const observed = daily.observedAt && Number.isFinite(Date.parse(daily.observedAt))
    ? daily.observedAt : null;
  return {
    kind: 'daily_card',
    readingId: `daily_${key}_${card.key}_${card.reversed ? 'r' : 'u'}`,
    occurredAt: observed ?? `${key}T12:00:00Z`,
    timezone: observed ? timeZone : 'UTC',
    locale,
    question: '',
    spreadLabel: label,
    cards: [{ name: card.name, position: label, reversed: card.reversed }],
    interpretation: [
      reading.meaning,
      `${reading.keyword}: ${reading.coreMeaning}`,
      `${en ? 'Question to reflect on' : 'Pergunta para refletir'}\n${reading.lifeQuestion}`,
      `${en ? 'What you can do now' : 'O que fazer agora'}\n${reading.counsel}`,
      `${en ? 'Five-minute practice' : 'Prática de cinco minutos'}\n${reading.ritual}`,
    ].join('\n\n'),
  };
}
