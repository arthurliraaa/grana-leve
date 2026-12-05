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
  assert.equal(r.bankTotal, 70, 'o banco cobrou nesta fatura: entra no total do banco');
});
test('sem arquivo: aponta o que sozinho explica a sobra e o que parece repetido', () => {
  const app = [a('1', '2026-11-10', 39.9, 'Streaming'), a('2', '2026-11-10', 39.9, 'Streaming'), a('3', '2026-11-11', 150, 'Mercado')];
  const e = explainDiff(189.9, 229.8, app);
  assert.equal(e.diff, -39.9);
  assert.deepEqual(e.suspects, ['1', '2']);
  assert.deepEqual(e.repeated, ['1', '2']);
  assert.deepEqual(explainDiff(300, 229.8, app).suspects, []);
});

test('parcelas de mesmo valor e dia não se confundem; as adiantadas no banco são achadas nas faturas seguintes', () => {
  const bank = [1, 2, 3].map(n => b(n, '2026-11-27', 80, 'LOJA (Parcela 0' + n + ' de 03)'));
  const app = [a('p1', '2026-11-27', 80, 'Loja', {installment: {n: 1, total: 3}})];
  const later = [2, 3].map(n => a('p' + n, '2027-0' + (n - 1) + '-27', 80, 'Loja', {installment: {n, total: 3}, key: '2027-0' + n}));
  const r = reconcileInvoice(bank.slice().reverse(), app, Object.assign({elsewhere: later}, period));
  assert.deepEqual(r.matched.map(p => [p.bank.key, p.app.id]), [[1, 'p1']]);
  assert.deepEqual(r.elsewhere.map(p => [p.bank.key, p.app.id]).sort(), [[2, 'p2'], [3, 'p3']]);
  assert.equal(r.onlyBank.length, 0);
});

test('o valor antecipado do banco casa com o pagamento adiantado registrado no app', () => {
  const bank = [b(1, '2026-11-10', 700, 'COMPRA'), b(2, '2026-11-28', -400, 'LOJA (Parcela 01 de 05)')];
  const r = reconcileInvoice(bank, [a('c', '2026-11-10', 700, 'Compra')], Object.assign({advances: [{amount: 400}]}, period));
  assert.equal(r.advanced.length, 1);
  assert.equal(r.onlyBank.length, 0);
  assert.equal(r.bankTotal, 300);
  assert.equal(r.appTotal, 300);
  assert.equal(r.diff, 0);
  const sem = reconcileInvoice(bank, [a('c', '2026-11-10', 700, 'Compra')], period);
  assert.equal(sem.onlyBank.length, 1, 'sem registrar o adiantamento, o crédito aparece como o que falta');
  assert.equal(sem.diff, -400);
});
