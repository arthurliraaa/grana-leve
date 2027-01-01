import {test} from 'node:test';
import assert from 'node:assert/strict';
import {frequentEntries, weekSummary} from '../../js/domain/habits.js';

const g = (date, amount, o = {}) => ({id: date + amount + (o.description || ''), type: 'expense', date, amount, category: 'alimentacao', paymentMethod: 'conta', ...o});
const TODAY = '2026-11-18';   // quarta-feira; a semana começou na segunda, 16/11

test('semana: soma de segunda até hoje e compara com os mesmos dias da semana passada', () => {
  const s = weekSummary([g('2026-11-16', 10.1), g('2026-11-18', 20.2), g('2026-11-15', 99), g('2026-11-09', 30), g('2026-11-11', 15.5), g('2026-11-12', 500), g('2026-11-19', 70)], TODAY);
  assert.deepEqual([s.mode, s.from, s.to, s.total, s.prev, s.gap], ['now', '2026-11-16', '2026-11-18', 30.3, 45.5, -15.2]);
});
test('semana: conta fixa, parcela antiga e ganho ficam de fora; estorno desconta', () => {
  const s = weekSummary([g('2026-11-16', 950, {billId: 'b', billKey: '2026-11'}), g('2026-11-17', 100, {installment: {n: 3, total: 10}}), g('2026-11-17', 40, {installment: {n: 1, total: 2}}),
    {...g('2026-11-17', 500), type: 'income'}, g('2026-11-17', 60), g('2026-11-18', -10, {reversal: {of: 'x'}})], TODAY);
  assert.equal(s.total, 90);
});
test('semana: total e o que é realmente meu', () => {
  const s = weekSummary([g('2026-11-17', 90, {split: {total: 90, mine: 30, people: [{person: 'Ana', amount: 60}]}}), g('2026-11-17', 50, {forOther: {person: 'Rui'}})], TODAY);
  assert.deepEqual([s.total, s.mine], [140, 30]);
});
test('semana: na segunda-feira, fala da semana que terminou', () => {
  const s = weekSummary([g('2026-11-16', 5), g('2026-11-15', 20), g('2026-11-09', 10), g('2026-11-08', 50), g('2026-11-02', 2)], '2026-11-16');
  assert.deepEqual([s.mode, s.from, s.to, s.total, s.prev], ['last', '2026-11-09', '2026-11-15', 30, 52]);
});
test('semana: categoria que mais pesou; sem gasto, não há frase', () => {
  const s = weekSummary([g('2026-11-17', 20), g('2026-11-17', 25, {category: 'lazer'}), g('2026-11-18', 10)], TODAY);
  assert.deepEqual(s.top, {category: 'alimentacao', value: 30});
  assert.equal(weekSummary([g('2026-11-09', 30)], TODAY), null);
  assert.equal(weekSummary([], TODAY), null);
});

test('frequentes: repete descrição, com o valor e a forma mais recentes, do mais comum ao menos', () => {
  const r = frequentEntries([g('2026-11-01', 8, {description: 'Café'}), g('2026-11-10', 9.5, {description: 'café ', paymentMethod: 'vale'}), g('2026-11-12', 9.5, {description: 'Cafe'}),
    g('2026-11-02', 20, {description: 'Uber', category: 'transporte'}), g('2026-11-11', 22, {description: 'Uber', category: 'transporte'}), g('2026-11-12', 300, {description: 'Tênis'})], TODAY);
  assert.deepEqual(r.map(x => [x.description, x.amount, x.category, x.count]), [['Cafe', 9.5, 'alimentacao', 3], ['Uber', 22, 'transporte', 2]]);
  assert.equal(r[0].last.date, '2026-11-12');
});
test('frequentes: ficam de fora conta fixa, parcela, estorno, divisão, gasto de outra pessoa, antigo e futuro', () => {
  const x = o => [g('2026-11-01', 10, {description: 'A', ...o}), g('2026-11-02', 10, {description: 'A', ...o})];
  for (const o of [{billId: 'b'}, {installment: {n: 1, total: 2}}, {reversal: {of: 'z'}}, {split: {total: 20, mine: 10}}, {forOther: {person: 'Rui'}}, {writeOff: true}, {type: 'income'}]) assert.deepEqual(frequentEntries(x(o), TODAY), []);
  assert.deepEqual(frequentEntries([g('2026-06-01', 10, {description: 'A'}), g('2026-11-02', 10, {description: 'A'})], TODAY), []);
  assert.deepEqual(frequentEntries([g('2026-12-01', 10, {description: 'A'}), g('2026-11-02', 10, {description: 'A'})], TODAY), []);
});
test('frequentes: sem descrição, só conta quando a categoria e o valor se repetem; no máximo 3', () => {
  assert.equal(frequentEntries([g('2026-11-01', 10), g('2026-11-02', 12)], TODAY).length, 0);
  assert.equal(frequentEntries([g('2026-11-01', 10), g('2026-11-02', 10)], TODAY)[0].description, '');
  const many = ['a', 'b', 'c', 'd'].flatMap(d => [g('2026-11-01', 1, {description: d}), g('2026-11-02', 1, {description: d})]);
  assert.equal(frequentEntries(many, TODAY).length, 3);
});
