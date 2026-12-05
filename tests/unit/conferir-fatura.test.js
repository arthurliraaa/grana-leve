import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileInvoice, explainDiff, parcelOf} from '../../js/domain/reconcile.js';

const b = (key, date, value, description) => ({key, date, value, description});
const a = (id, date, value, description, extra) => Object.assign({id, date, value, description}, extra || {});
const period = {from: '2026-10-29', to: '2026-12-01'};

test('casa por valor mesmo com a data alguns dias diferente, sem usar o mesmo lançamento duas vezes', () => {
  const r = reconcileInvoice([b(1, '2026-11-12', 50, 'MERCADO'), b(2, '2026-11-12', 50, 'MERCADO')], [a('x', '2026-11-10', 50, 'mercado')], period);
  assert.equal(r.matched.length, 1);
  assert.equal(r.matched[0].daysApart, 2);
  assert.equal(r.onlyBank.length, 1, 'a segunda compra igual falta no app');
  assert.equal(r.diff, 50);
});
test('a data igual tem prioridade', () => {
  const r = reconcileInvoice([b(1, '2026-11-10', 30, 'A')], [a('longe', '2026-11-13', 30, 'z'), a('certo', '2026-11-10', 30, 'y')], period);
  assert.equal(r.matched[0].app.id, 'certo');
  assert.deepEqual(r.onlyApp.map(x => x.id), ['longe']);
});
test('parcela casa pelo número dela, mesmo com a data da compra original', () => {
  assert.deepEqual(parcelOf('LOJA XYZ PARC 03/10'), {n: 3, total: 10});
  assert.deepEqual(parcelOf('Loja Parcela 2 de 6'), {n: 2, total: 6});
  assert.equal(parcelOf('UBER 99'), null);
  const r = reconcileInvoice([b(1, '2026-09-05', 120, 'LOJA PARC 03/10')], [a('p', '2026-11-05', 120, 'Loja', {installment: {n: 3, total: 10}})], period);
  assert.equal(r.matched.length, 1);
  assert.equal(r.outside.length, 0);
});
test('valor diferente, falta no app, só no app e crédito', () => {
  const r = reconcileInvoice(
    [b(1, '2026-11-10', 89.9, 'FARMACIA SAO JOAO'), b(2, '2026-11-15', 40, 'PADARIA'), b(3, '2026-11-20', -25, 'ESTORNO LOJA')],
    [a('f', '2026-11-10', 79.9, 'Farmacia'), a('s', '2026-11-18', 15, 'Estacionamento')], period);
  assert.deepEqual(r.differ.map(p => [p.bank.value, p.app.value]), [[89.9, 79.9]]);
  assert.deepEqual(r.onlyBank.map(x => x.key), [2, 3]);
  assert.deepEqual(r.onlyApp.map(x => x.id), ['s']);
  assert.equal(r.bankTotal, 104.9);
  assert.equal(r.appTotal, 94.9);
  assert.equal(r.diff, 10);
});
test('o que está na fatura vizinha não vira “falta no app”; o que é de outro período fica fora da conta', () => {
  const r = reconcileInvoice([b(1, '2026-11-30', 70, 'POSTO'), b(2, '2026-08-01', 33, 'ANTIGO')], [], Object.assign({elsewhere: [{id: 'n', date: '2026-11-29', value: 70, key: '2027-01'}]}, period));
  assert.equal(r.elsewhere.length, 1);
  assert.equal(r.outside.length, 1);
  assert.equal(r.onlyBank.length, 0);
  assert.equal(r.bankTotal, 0);
});
test('sem arquivo: aponta o que sozinho explica a sobra e o que parece repetido', () => {
  const app = [a('1', '2026-11-10', 39.9, 'Streaming'), a('2', '2026-11-10', 39.9, 'Streaming'), a('3', '2026-11-11', 150, 'Mercado')];
  const e = explainDiff(189.9, 229.8, app);
  assert.equal(e.diff, -39.9);
  assert.deepEqual(e.suspects, ['1', '2']);
  assert.deepEqual(e.repeated, ['1', '2']);
  assert.deepEqual(explainDiff(300, 229.8, app).suspects, []);
});
