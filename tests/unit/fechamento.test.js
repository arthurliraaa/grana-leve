import test from 'node:test';
import assert from 'node:assert/strict';
import {monthClosing} from '../../js/domain/closing.js';

const tx = (id, type, amount, date, cat, extra) => Object.assign({id, type, amount, date, category: cat || 'outros', description: id, paymentMethod: 'conta'}, extra || {});
const list = [
  tx('sal', 'income', 3000, '2026-11-05', 'salario'),
  tx('mercado', 'expense', 800, '2026-11-10', 'alimentacao'),
  tx('uber', 'expense', 200, '2026-11-12', 'transporte'),
  tx('cinema', 'expense', 100, '2026-11-20', 'lazer'),
  tx('salO', 'income', 3000, '2026-10-05', 'salario'),
  tx('mercadoO', 'expense', 600, '2026-10-10', 'alimentacao'),
  tx('uberO', 'expense', 300, '2026-10-12', 'transporte'),
  tx('maria', 'expense', 150, '2026-11-15', 'lazer', {forOther: {person: 'Maria', receivableId: 'r1'}})
];

test('o mês fechado: entrou, saiu (só o seu), o que sobrou e a comparação com o anterior', () => {
  const c = monthClosing(list, '2026-11', '2026-10', '2026-12-02');
  assert.equal(c.income, 3000);
  assert.equal(c.expense, 1100, 'o que a Maria deve não é gasto seu');
  assert.equal(c.balance, 1900);
  assert.equal(c.others, 150, 'a parte de outras pessoas vem à parte');
  assert.equal(c.prev.expense, 900);
  assert.equal(c.expenseDeltaPct, 22, 'gastou 22% a mais que em outubro');
  assert.equal(c.keptPct, 63);
});
test('as categorias vêm da maior para a menor, com a diferença do mês anterior', () => {
  const c = monthClosing(list, '2026-11', '2026-10', '2026-12-02');
  assert.deepEqual(c.top.map(x => [x.id, x.amount, x.delta]), [['alimentacao', 800, 200], ['transporte', 200, -100], ['lazer', 100, 100]]);
});
test('o maior gasto é o seu, não o de outra pessoa', () => {
  const c = monthClosing(list.concat([tx('tv', 'expense', 2000, '2026-11-02', 'lazer', {forOther: {person: 'Ana', receivableId: 'r2'}})]), '2026-11', '2026-10', '2026-12-02');
  assert.equal(c.biggest.description, 'mercado');
  assert.equal(c.biggest.amount, 800);
});
test('sem ganho lançado não inventa porcentagem; sem mês anterior não compara', () => {
  const c = monthClosing([tx('a', 'expense', 50, '2026-11-03')], '2026-11', '2026-10', '2026-12-02');
  assert.equal(c.keptPct, null);
  assert.equal(c.expenseDeltaPct, null);
  assert.equal(c.count, 1);
});
