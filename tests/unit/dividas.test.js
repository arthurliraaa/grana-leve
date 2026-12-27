// Contas que saíram da tela (A2-17): dívidas, pagamento parcial da fatura, totais da lista e relatório do cartão.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {debtLeft, debtInstallments, debtPay} from '../../js/domain/debts.js';
import {partialPlan, cardReport} from '../../js/domain/cards.js';
import {listTotals} from '../../js/domain/transactions.js';

test('dívida: o que falta, parcelas e novo valor pago, em centavos', () => {
  const d = {totalAmount: 100, paidAmount: 0.3, monthlyPayment: 33.3};
  assert.equal(debtLeft(d), 99.7);
  assert.deepEqual(debtInstallments(d), {per: 33.3, total: 4, left: 3});
  assert.equal(debtInstallments({totalAmount: 100}), null);
  assert.equal(debtPay(d, 0.1), 0.4);
  assert.equal(debtPay(d, 500), 100, 'não passa do total');
  assert.equal(debtLeft({totalAmount: 10, paidAmount: 12}), 0);
});

test('pagamento parcial da fatura: resto, juros e erros', () => {
  assert.deepEqual(partialPlan(300, 100, 'aberto', 0, 0, 12.5), {paidNow: 100, rest: 200, fee: 12.5});
  assert.deepEqual(partialPlan(300, 100, 'parcelado', 4, 55, 0), {paidNow: 100, rest: 200, n: 4, parcel: 55, fee: 20});
  assert.deepEqual(partialPlan(300, 100, 'adiantado'), {paidNow: 100, rest: 200});
  assert.match(partialPlan(300, null, 'aberto').error, /Informe quanto você pagou/);
  assert.match(partialPlan(300, 0, 'adiantado').error, /Se não pagou nada/);
  assert.match(partialPlan(300, 300, 'aberto').error, /paga a fatura toda/);
  assert.match(partialPlan(300, 100, 'parcelado', 1, 200).error, /2 a 48/);
  assert.match(partialPlan(300, 100, 'parcelado', 4, 0).error, /valor de cada parcela/);
  assert.match(partialPlan(300, 100, 'parcelado', 4, 10).error, /menos que o que faltou/);
});

const t = (type, amount, extra) => ({id: type + amount, type, amount, category: 'lazer', date: '2026-11-01', ...extra});

test('totais da lista: meu × de outras pessoas, sem erro de ponto flutuante', () => {
  const list = [t('income', 0.1), t('income', 0.2), t('expense', 0.1, {paymentMethod: 'cartao'}), t('expense', 0.2, {paymentMethod: 'vale'}),
    t('expense', 50, {forOther: {person: 'Ana'}})];
  assert.deepEqual(listTotals(list), {income: 0.3, expense: 0.3, others: 50, onCard: 0.1, onVale: 0.2});
});

test('relatório do cartão: por fatura, categoria e pessoa', () => {
  const items = {'2026-10': [t('expense', 0.1), t('expense', 0.2)], '2026-11': [t('expense', 90, {forOther: {person: 'Ana '}}), t('expense', 10)]};
  const r = cardReport(['2026-10', '2026-11'], k => items[k], {who: 'all', cat: 'all'});
  assert.deepEqual(r.rows.map(x => [x.key, x.mine, x.others, x.total]), [['2026-10', 0.3, 0, 0.3], ['2026-11', 10, 90, 100]]);
  assert.equal(r.total, 100.3); assert.equal(r.mine, 10.3); assert.equal(r.others, 90);
  assert.equal(r.byCat.lazer, 100.3); assert.equal(r.catItems.lazer.length, 4);
  assert.deepEqual(r.people, [{person: 'Ana', value: 90}]);
  assert.equal(cardReport(['2026-11'], k => items[k], {who: 'mine', cat: 'all'}).total, 10);
});
