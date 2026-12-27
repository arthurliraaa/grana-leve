// Auditoria 2, onda 2: regras de dinheiro que ainda faltavam (decisões do usuário em 2026-11-07).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cardUsed, invoiceLeft} from '../../js/domain/cards.js';
import {voucherBalance, voucherAmountFor, voucherAmountPatch} from '../../js/domain/vouchers.js';
import {statusForPct} from '../../js/domain/budgets.js';
import {reversalPlan} from '../../js/domain/transactions.js';
import {billMonthOf, projectionBills} from '../../js/domain/month-summary.js';

const card = {id: 'c1', name: 'Nubank', closingDay: 3, dueDay: 10, limit: 1000, paidInvoices: []};
const buy = (id, date, amount) => ({id, type: 'expense', amount, category: 'compras', date, paymentMethod: 'cartao', cardId: 'c1'});

test('A2-04: estorno numa fatura sem compras libera o limite e abate a próxima compra', () => {
  const list = [buy('a', '2026-10-01', 100), {...buy('r', '2026-10-20', -100), invoiceKey: '2026-11', reversal: {of: 'a'}}];
  assert.equal(invoiceLeft(list, card, '2026-10'), 100, 'a fatura já fechada continua devida; a sobra vai para a seguinte');
  assert.equal(cardUsed(list, card, '2026-10-21'), 0);
  list.push(buy('b', '2026-11-20', 30));
  assert.equal(cardUsed(list, card, '2026-11-21'), 30, '100 da fatura antiga + 30, menos os 100 de crédito');
  list.push(buy('d', '2026-12-20', 100));
  assert.equal(cardUsed(list, card, '2026-12-21'), 130);
  assert.equal(cardUsed(list, {...card, paidInvoices: ['2026-10']}, '2026-12-21'), 30, 'paga a antiga, sobra o que o crédito não cobriu');
});

const vale = extra => ({id: 'v1', name: 'VR', amount: 500, carryOver: true, initialBalance: 100, startDate: '2026-01-10', ...extra});
const spend = (date, amount) => ({id: 's' + date, type: 'expense', amount, date, paymentMethod: 'vale', voucherId: 'v1'});

test('A2-13: gasto agendado no vale não desconta do saldo de hoje', () => {
  for (const v of [vale(), vale({carryOver: false, initialBalance: null}), vale({creditDay: 5}), vale({creditDay: 5, carryOver: false})]){
    const antes = voucherBalance(v, [], [v], '2026-11-07');
    assert.equal(voucherBalance(v, [spend('2026-11-20', 80)], [v], '2026-11-07'), antes, JSON.stringify(v));
    assert.equal(voucherBalance(v, [spend('2026-11-07', 80)], [v], '2026-11-07'), antes - 80);
  }
});

test('A2-05: mudar o valor mensal do vale vale do mês da mudança em diante', () => {
  for (const creditDay of [null, 1]){
    const v = vale({initialBalance: 0, startDate: '2026-01-01', creditDay});
    const antes = voucherBalance(v, [], [v], '2026-11-07');
    Object.assign(v, voucherAmountPatch(v, 600, '2026-11-07'));
    assert.equal(v.amount, 600);
    assert.equal(voucherAmountFor(v, '2026-10'), 500);
    assert.equal(voucherAmountFor(v, '2026-11'), 600);
    assert.equal(voucherBalance(v, [], [v], '2026-11-07'), antes + 100, 'só novembro muda');
    Object.assign(v, voucherAmountPatch(v, 700, '2026-11-20'));
    assert.equal(voucherAmountFor(v, '2026-10'), 500);
    assert.equal(voucherAmountFor(v, '2026-12'), 700);
  }
});

test('A2-16: exatamente 100% do planejado é "no limite"; estoura só acima', () => {
  assert.equal(statusForPct(1), 'warning');
  assert.equal(statusForPct((0.1 + 0.2) / 0.3), 'warning', 'resto de ponto flutuante não estoura');
  assert.equal(statusForPct(1.01), 'critical');
});

const parc = (id, n, date) => ({id, type: 'expense', amount: 100, date, installment: {group: 'g', n, total: 4}});
const rev = (of, amount) => ({id: 'r' + of + amount, type: 'expense', amount: -amount, reversal: {of}});

test('A2-22: estorno parcial de parcelada deixa o resto disponível', () => {
  const group = [parc('p1', 1, '2026-09-01'), parc('p2', 2, '2026-10-01'), parc('p3', 3, '2026-11-01'), parc('p4', 4, '2026-12-01')];
  const list = [...group, rev('p3', 10)];
  const plan = reversalPlan(group, list, '2026-11-07');
  assert.equal(plan.already, 10);
  assert.equal(plan.base, 290);
  assert.equal(plan.toGo, 390);
  assert.deepEqual(plan.future.map(f => [f.tx.id, f.left]), [['p4', 100]]);
  list.push(rev('p4', 40));
  assert.deepEqual(reversalPlan(group, list, '2026-11-07').future.map(f => f.left), [60]);
  assert.equal(reversalPlan(group, list, '2026-11-07').base, 290, 'crédito de parcela futura não reduz o já cobrado');
  const single = {id: 'u', type: 'expense', amount: 50, date: '2026-12-20'};
  assert.equal(reversalPlan([single], [single, rev('u', 20)], '2026-11-07').base, 30, 'à vista conta mesmo agendada');
});

test('A2-12: conta fixa no cartão entra no mês em que vence a fatura', () => {
  const c = {id: 'c1', closingDay: 25, dueDay: 5};
  const occ = (pay, date) => ({b: {pay}, date, key: date.slice(0, 7), amount: 40});
  assert.equal(billMonthOf(occ('card:c1', '2026-11-28'), [c]), '2027-01', 'fecha 25/12, vence 05/01');
  assert.equal(billMonthOf(occ('card:c1', '2026-11-10'), [c]), '2026-12');
  assert.equal(billMonthOf(occ('acc:a', '2026-11-28'), [c]), '2026-11');
  const months = {'2026-10': [occ('card:c1', '2026-10-10')], '2026-11': [occ('card:c1', '2026-11-10'), occ('acc:a', '2026-11-12')], '2026-12': [occ('card:c1', '2026-12-10')]};
  const get = k => months[k] || [];
  assert.deepEqual(projectionBills('2026-12', get, [c], '2026-11-07').map(o => o.date), ['2026-11-10']);
  assert.deepEqual(projectionBills('2026-11', get, [c], '2026-11-07').map(o => o.date), ['2026-11-12'], 'a de outubro já passou');
});
