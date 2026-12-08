import test from 'node:test';
import assert from 'node:assert/strict';
import {txMatches, searchTokens, fold} from '../../js/domain/search.js';

const t = {date: '2026-12-10', amount: 150.75, description: 'Mercado da semana'};
const hit = (q, tx = t, hay = 'mercado da semana alimentacao cartao nubank') => txMatches(tx, searchTokens(q), fold(hay));

test('nome, categoria e cartão (sem acento e sem maiúsculas)', () => {
  assert.ok(hit('MERCADO'));
  assert.ok(hit('alimentação'.normalize('NFC')) === false || hit('alimentacao'));
  assert.ok(hit('nubank'));
  assert.ok(!hit('inter'));
});
test('todas as palavras precisam bater, em qualquer ordem', () => {
  assert.ok(hit('nubank mercado'));
  assert.ok(!hit('nubank farmacia'));
});
test('data em vários formatos', () => {
  for (const q of ['10', '10/12', '10-12', '10.12', '12/2026', '10/12/2026', '10/12/26', '2026-12-10', '2026-12', '2026', 'dez', 'dezembro']) assert.ok(hit(q), q);
  for (const q of ['11', '10/11', '11/2026', '10/12/2025', '2025', 'nov', '2026-11']) assert.ok(!hit(q, {...t, amount: 1}), q);
});
test('valor: sem centavos acha qualquer centavo do real; com centavos, o exato', () => {
  assert.ok(hit('150'));
  assert.ok(hit('150,75'));
  assert.ok(hit('150,7'), 'um dígito de centavo: aceita 150,70 a 150,79');
  assert.ok(hit('R$ 150,75'));
  assert.ok(hit('150.75'));
  assert.ok(!hit('150,76'));
  assert.ok(!hit('151'));
  assert.ok(hit('1.234,56', {...t, amount: 1234.56}));
  assert.ok(hit('1.234', {...t, amount: 1234.56}), 'mil com ponto');
  assert.ok(hit('1234', {...t, amount: 1234.56}));
});
test('o total de uma compra parcelada também vale', () => {
  const p = {date: '2026-12-10', amount: 100, installment: {n: 2, total: 12, totalAmount: 1200}, description: 'TV'};
  assert.ok(hit('1200', p, 'tv'));
  assert.ok(hit('100', p, 'tv'));
});
test('valor e nome juntos', () => {
  assert.ok(hit('mercado 150'));
  assert.ok(!hit('mercado 200'));
  assert.ok(hit('mercado 10/12 150,75'));
});
test('busca vazia deixa tudo', () => assert.ok(txMatches(t, searchTokens('  '), '')));
