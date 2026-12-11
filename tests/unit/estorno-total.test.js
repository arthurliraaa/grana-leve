import test from 'node:test';
import assert from 'node:assert/strict';
import {invoiceDueTotal, invoiceTotal, invoiceLeft, creditCarryIn} from '../../js/domain/cards.js';

const card = {id: 'c1', name: 'Inter', closingDay: 28, dueDay: 5, limit: 3000};
const parcel = (n, amount, key, extra) => Object.assign({id: 'p' + n, type: 'expense', paymentMethod: 'cartao', cardId: 'c1', amount, date: key + '-10', invoiceKey: key, installment: {group: 'g', n, total: 3, baseDescription: 'Fone', totalAmount: 300}}, extra || {});
const credit = (amount, key, of) => ({id: 'cr', type: 'expense', paymentMethod: 'cartao', cardId: 'c1', amount: -amount, date: key + '-12', invoiceKey: key, reversal: {of, whole: true}});
const base = [parcel(1, 100, '2026-12'), parcel(2, 100, '2027-01'), parcel(3, 100, '2027-02')];

test('sem estorno nada muda', () => {
  assert.equal(invoiceDueTotal(base, card, '2027-01'), 100);
  assert.equal(creditCarryIn(base, card, '2027-02'), 0);
});
test('crédito da compra toda numa fatura: o que passa do valor da fatura abate as seguintes, e as parcelas continuam lá', () => {
  const list = base.concat([credit(300, '2026-12', 'p1')]);
  assert.equal(invoiceTotal(list, card, '2026-12'), -200, 'a fatura do crédito fica negativa (100 − 300)');
  assert.equal(invoiceLeft(list, card, '2026-12'), 0, 'e não há nada a pagar nela');
  assert.equal(creditCarryIn(list, card, '2027-01'), 200);
  assert.equal(invoiceDueTotal(list, card, '2027-01'), -100, '100 da parcela − 200 de crédito que veio');
  assert.equal(invoiceLeft(list, card, '2027-01'), 0);
  assert.equal(creditCarryIn(list, card, '2027-02'), 100);
  assert.equal(invoiceDueTotal(list, card, '2027-02'), 0, 'o crédito acaba exatamente na última parcela');
  assert.equal(invoiceLeft(list, card, '2027-02'), 0);
});
test('crédito menor que a fatura só abate nela', () => {
  const list = base.concat([credit(60, '2026-12', 'p1')]);
  assert.equal(invoiceLeft(list, card, '2026-12'), 40);
  assert.equal(creditCarryIn(list, card, '2027-01'), 0);
  assert.equal(invoiceLeft(list, card, '2027-01'), 100);
});
test('o crédito atravessa um mês sem compras', () => {
  const list = [parcel(1, 100, '2026-12'), parcel(3, 100, '2027-03'), credit(300, '2026-12', 'p1')];
  assert.equal(creditCarryIn(list, card, '2027-03'), 200);
  assert.equal(invoiceLeft(list, card, '2027-03'), 0);
});
