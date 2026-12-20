import test from 'node:test';
import assert from 'node:assert/strict';
import {expandPurchase, purchaseDateOf} from '../../js/domain/transactions.js';
import {txInvoiceKey} from '../../js/domain/cards.js';

test('parcela mostra o dia da compra e continua na fatura dela', () => {
  const card = {id: 'c1', closingDay: 20, dueDay: 27};
  const parts = expandPurchase({type: 'expense', paymentMethod: 'cartao', cardId: 'c1', amount: 300, date: '2026-09-27', createdAt: 1}, 3, 'g', 'Compra', 1);
  assert.deepEqual(parts.map(purchaseDateOf), ['2026-09-27', '2026-09-27', '2026-09-27']);
  assert.deepEqual(parts.map(t => txInvoiceKey(t, card)), ['2026-10', '2026-11', '2026-12']);
});
test('cadastro antigo sem purchaseDate volta n−1 meses; compra à vista usa a própria data', () => {
  assert.equal(purchaseDateOf({date: '2026-11-27', installment: {n: 3}}), '2026-09-27');
  assert.equal(purchaseDateOf({date: '2026-11-27'}), '2026-11-27');
});
