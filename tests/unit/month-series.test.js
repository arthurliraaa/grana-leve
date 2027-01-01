import {test, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {monthTotals, monthOthers, setMonthResolver} from '../../js/domain/transactions.js';
import {money} from '../../js/domain/money.js';
import {balanceSeries, sameDayGap, spendSeries, spentByCategory} from '../../js/domain/month-series.js';

const gasto = (date, amount, more = {}) => ({id: date + amount, type: 'expense', category: 'lazer', paymentMethod: 'conta', date, amount, ...more});
const soma = o => money(Object.values(o).reduce((a, b) => a + b, 0));
afterEach(() => setMonthResolver(null));

test('spendSeries: soma dia a dia até hoje e termina no total de “Gastos do mês”', () => {
  const list = [gasto('2026-11-03', 10.1), gasto('2026-11-03', 20.2), gasto('2026-11-10', 5), gasto('2026-11-25', 99), gasto('2026-10-10', 7), {type: 'income', category: 'salario', date: '2026-11-05', amount: 1000}];
  const s = spendSeries(list, '2026-11', '2026-11-17');
  assert.equal(s.days, 30);
  assert.equal(s.values.length, 17);
  assert.deepEqual([s.values[1], s.values[2], s.values[9], s.values[16]], [0, 30.3, 35.3, 35.3]);
  assert.equal(s.values.at(-1), monthTotals(list, '2026-11', '2026-11-17').expenseDone);
});

test('spendSeries: mês passado vai até o último dia; mês que ainda não chegou fica vazio', () => {
  const list = [gasto('2026-02-28', 8)];
  assert.equal(spendSeries(list, '2026-02', '2026-11-17').values.length, 28);
  assert.equal(spendSeries(list, '2026-02', '2026-11-17').values.at(-1), 8);
  assert.deepEqual(spendSeries(list, '2026-12', '2026-11-17').values, []);
});

test('spendSeries: compra no cartão conta no mês da fatura; feita antes do mês, entra no dia 1', () => {
  setMonthResolver(t => t.fatura || null);
  const list = [gasto('2026-10-20', 50, {fatura: '2026-11'}), gasto('2026-11-14', 30, {fatura: '2026-12'}), gasto('2026-11-02', 4)];
  assert.deepEqual(spendSeries(list, '2026-11', '2026-11-03').values, [50, 54, 54]);
});

test('spendSeries: total inclui a parte de outras pessoas, “meu” não; “não vai devolver” não soma duas vezes', () => {
  const list = [
    gasto('2026-11-02', 100, {split: {people: [{person: 'Bia', share: 40}]}}),
    gasto('2026-11-03', 60, {forOther: {person: 'Carlos'}}),
    gasto('2026-11-04', 60, {writeOff: true}),
    gasto('2026-11-05', -10, {reversal: {of: 'x'}})
  ];
  const mine = monthTotals(list, '2026-11', '2026-11-17').expenseDone, others = monthOthers(list, '2026-11', '2026-11-17');
  assert.equal(spendSeries(list, '2026-11', '2026-11-17').values.at(-1), money(mine + others));
  assert.equal(spendSeries(list, '2026-11', '2026-11-17', true).values.at(-1), mine);
  assert.equal(soma(spentByCategory(list, '2026-11', '2026-11-17')), money(mine + others));
  assert.equal(soma(spentByCategory(list, '2026-11', '2026-11-17', true)), mine);
});

test('spentByCategory: só o que já aconteceu', () => {
  const list = [gasto('2026-11-02', 10), gasto('2026-11-02', 5, {category: 'saude'}), gasto('2026-11-20', 80)];
  assert.deepEqual(spentByCategory(list, '2026-11', '2026-11-17'), {lazer: 10, saude: 5});
});

test('sameDayGap: compara o mesmo dia dos dois meses, mesmo quando o outro mês é mais curto', () => {
  assert.equal(sameDayGap({values: [10, 20, 30.5]}, {values: [5, 6, 10, 90]}), 20.5);
  assert.equal(sameDayGap({values: [1, 1, 9]}, {values: [2, 4]}), 5);
  assert.equal(sameDayGap({values: [1]}, {values: []}), null);
});

test('balanceSeries: volta no tempo pelos movimentos e segue com o que ainda vai cair', () => {
  const moves = [{date: '2026-11-05', amount: 1000}, {date: '2026-11-10', amount: -200}, {date: '2026-10-30', amount: -50}];
  const s = balanceSeries({moves, balance: 1300, key: '2026-11', today: '2026-11-12', ahead: [{date: '2026-11-20', amount: -300}, {date: null, amount: -100}, {date: '2026-11-08', amount: -40}, {date: '2026-11-30', amount: 500}], end: 1360});
  assert.equal(s.past.length, 12);
  assert.deepEqual([s.past[0], s.past[4], s.past[9], s.past[11]], [500, 1500, 1300, 1300]);
  // Sem data ou já vencido: sai amanhã.
  assert.deepEqual([s.next[0], s.next[1], s.next[8], s.next.at(-1)], [1300, 1160, 860, 1360]);
  assert.equal(s.next.length, 30 - 12 + 1);
});

test('balanceSeries: conta cadastrada no meio do mês começa no dia dela; o fim é sempre o previsto', () => {
  const s = balanceSeries({moves: [{date: '2026-11-11', amount: -10}], balance: 90, key: '2026-11', today: '2026-11-12', ahead: [], end: 70, since: '2026-11-10'});
  assert.equal(s.from, 10);
  assert.deepEqual(s.past, [100, 90, 90]);
  assert.equal(s.next.at(-1), 70);
});

test('balanceSeries: no último dia do mês não há o que prever', () => {
  const s = balanceSeries({moves: [], balance: 5, key: '2026-11', today: '2026-11-30', ahead: [], end: 5});
  assert.equal(s.past.length, 30);
  assert.deepEqual(s.next, [5]);
});
