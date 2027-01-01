import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildIcs, dueDates} from '../../js/domain/agenda.js';

const TODAY = '2026-11-17';
const card = {id: 'c1', name: 'Nubank', closingDay: 3, dueDay: 10, limit: 1000};
const buy = (date, amount, o = {}) => ({id: date, type: 'expense', date, amount, paymentMethod: 'cartao', cardId: 'c1', category: 'lazer', ...o});
const bill = {id: 'b1', name: 'Internet', amount: 100, dueDay: 20, every: 1, startMonth: '2026-01', pay: 'conta'};

test('vencimentos: fatura com valor em aberto e conta fixa, de hoje em diante, em ordem', () => {
  const r = dueDates({today: TODAY, months: 2, cards: [card], transactions: [buy('2026-11-15', 50)], bills: [bill]});
  assert.deepEqual(r.map(x => [x.date, x.title]), [['2026-11-20', 'Vence: Internet'], ['2026-12-10', 'Vence: fatura Nubank'], ['2026-12-20', 'Vence: Internet'], ['2027-01-20', 'Vence: Internet']]);
});
test('vencimentos: conta paga, pulada ou no cartão fica de fora; nenhum valor aparece', () => {
  const r = dueDates({today: TODAY, months: 1, cards: [card], transactions: [buy('2026-11-15', 77)], bills: [{...bill, paid: {'2026-11': {skipped: true}}}, {...bill, id: 'b2', name: 'Streaming', pay: 'card:c1'}]});
  assert.deepEqual(r.map(x => x.title), ['Vence: fatura Nubank', 'Vence: Internet']);
  assert.ok(!/77|R\$/.test(buildIcs(r, new Date(0))));
});
test('ics: dia inteiro, aviso às 9h da véspera, identificador que não muda e linhas no formato certo', () => {
  const ics = buildIcs([{uid: 'bill-b1-2026-11', date: '2026-11-30', title: 'Vence: Água, luz; gás \\ condomínio do prédio da rua muito comprida de João Pessoa'}], new Date('2026-11-17T15:00:00Z'));
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  for (const l of ['UID:bill-b1-2026-11@grana-leve', 'DTSTAMP:20261117T150000Z', 'DTSTART;VALUE=DATE:20261130', 'DTEND;VALUE=DATE:20261201', 'TRIGGER:-PT15H', 'TRANSP:TRANSPARENT']) assert.ok(ics.includes(l + '\r\n'), l);
  assert.ok(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75), 'linhas de até 75 bytes');
  assert.ok(ics.replace(/\r\n /g, '').includes('SUMMARY:Vence: Água\\, luz\\; gás \\\\ condomínio do prédio da rua muito comprida de João Pessoa'));
});
