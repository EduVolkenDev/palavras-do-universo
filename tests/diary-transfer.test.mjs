import {test} from 'node:test';
import assert from 'node:assert/strict';
import {acceptsDiaryReply,buildDiaryReading,diaryOrigin} from '../src/lib/client/diary-transfer.ts';
import {dailyCardForDiary} from '../src/lib/client/daily-card-diary.ts';
import {readFileSync} from 'node:fs';

const input={readingId:null,occurredAt:'2026-10-01T12:00:00Z',timezone:'Europe/London',locale:'pt-BR',question:'Minha pergunta',spreadLabel:'Três cartas',interpretation:'Uma leitura',cards:[{name:'A Estrela',position:'Caminho',reversed:false,meaning:'not exported',assetPath:'/not-exported'}]};
test('export preserves content, strips extra card fields and uses stable IDs for unsynced readings',async()=>{
  const one=await buildDiaryReading(input);const two=await buildDiaryReading({...input,occurredAt:'2026-10-02T12:00:00Z'});
  assert.equal(one.readingId,two.readingId);assert.match(one.readingId,/^local_[a-f0-9]{64}$/);
  assert.deepEqual(one.cards,[{name:'A Estrela',position:'Caminho',reversed:false}]);
  assert.equal((await buildDiaryReading({...input,readingId:'real-reading'})).readingId,'real-reading');
  await assert.rejects(buildDiaryReading({...input,interpretation:'x'.repeat(20001)}));
});
test('destination and replies require exact origins, window and nonce',()=>{
  assert.equal(diaryOrigin(undefined),'https://diario.palavrasdouniverso.com');
  assert.equal(diaryOrigin('http://localhost:4325',true),'http://localhost:4325');
  assert.throws(()=>diaryOrigin('http://localhost:4325',false));
  assert.throws(()=>diaryOrigin('https://diario.palavrasdouniverso.com.evil.test'));
  const target={};const event={origin:diaryOrigin(undefined),source:target,data:{nonce:'n',type:'du:pdu-ready'}};
  assert.equal(acceptsDiaryReply(event,target,event.origin,'n','du:pdu-ready'),true);
  assert.equal(acceptsDiaryReply(event,{},event.origin,'n','du:pdu-ready'),false);
  assert.equal(acceptsDiaryReply(event,target,event.origin,'other','du:pdu-ready'),false);
});

test('daily cards keep their day, full reading and a stable identity across locales', async () => {
  const daily = {
    today: { key: '2026-11-13', timeZone: 'Pacific/Kiritimati' },
    observedAt: '2026-11-12T10:30:00Z',
    card: { key: 'the-star', name: 'A Estrela', reversed: true },
    reading: { meaning: 'Sentido', keyword: 'Palavra', coreMeaning: 'Significado', lifeQuestion: 'Pergunta?', counsel: 'Conselho', ritual: 'Prática' },
  };
  const pt = await buildDiaryReading(dailyCardForDiary(daily, 'pt-BR'));
  const en = await buildDiaryReading(dailyCardForDiary({...daily, card: {...daily.card, name: 'The Star'}}, 'en'));
  const tomorrow = dailyCardForDiary({...daily, today: {...daily.today, key: '2026-11-14'}}, 'pt-BR');
  assert.equal(pt.kind, 'daily_card');
  assert.equal(pt.readingId, en.readingId);
  assert.notEqual(pt.readingId, tomorrow.readingId);
  assert.equal(pt.question, '');
  assert.equal(pt.occurredAt, '2026-11-12T10:30:00.000Z');
  assert.equal(pt.timezone, 'Pacific/Kiritimati');
  assert.deepEqual(pt.cards, [{name:'A Estrela', position:'Carta do Dia', reversed:true}]);
  for (const text of Object.values(daily.reading)) assert.ok(pt.interpretation.includes(text));
  const older = dailyCardForDiary({...daily, observedAt: undefined}, 'pt-BR');
  assert.equal(older.occurredAt, '2026-11-13T12:00:00Z');
  assert.equal(older.timezone, 'UTC');
});

test('opening the daily card only prepares a snapshot for an explicit Diary action', () => {
  const page = readFileSync(new URL('../src/app/carta-do-dia/DailyCardExperience.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /SaveDailyCardButton|saved-messages|saveLocalMessage/);
  assert.match(page, /<SaveToDiaryButton[^>]*reading=\{diaryReading\}/);
});
