import test from 'node:test';
import assert from 'node:assert/strict';
import {assumeManualSalary} from '../../js/domain/forecasts.js';

const occ = (id, date, amount, received, cat) => ({f: {id, category: cat || 'salario', amount}, date, received});
const inc = (id, date, amount, extra) => Object.assign({id, type: 'income', category: 'salario', date, amount}, extra || {});
const KEY = '2026-12';

test('salário lançado à mão cobre a previsão pendente do mês', () => {
  const o = assumeManualSalary([occ('f1', '2026-12-05', 1830.62)], KEY, [{id: 'f1', category: 'salario', received: {}}], [inc('t1', '2026-12-05', 1830.62)]);
  assert.equal(o[0].received, 1830.62);
});
test('sem lançamento de salário, nada muda; ganho de outra categoria também não', () => {
  const f = [{id: 'f1', category: 'salario', received: {}}];
  assert.equal(assumeManualSalary([occ('f1', '2026-12-05', 1830.62)], KEY, f, [])[0].received, undefined);
  assert.equal(assumeManualSalary([occ('f1', '2026-12-05', 1830.62)], KEY, f, [inc('t', '2026-12-05', 500, {category: 'outros_receita', description: 'Auxílio'})])[0].received, undefined);
});
test('o que o “Já caiu” já registrou não é contado de novo', () => {
  const f = [{id: 'f1', category: 'salario', received: {[KEY]: 1800}}];
  const o = assumeManualSalary([occ('f1', '2026-12-05', 1800, 1800)], KEY, f, [inc('t1', '2026-12-05', 1800)]);
  assert.equal(o[0].received, 1800);
  const dois = [{id: 'f1', category: 'salario', received: {[KEY]: 1800}}, {id: 'f2', category: 'salario', received: {}}];
  const r = assumeManualSalary([occ('f1', '2026-12-05', 1800, 1800), occ('f2', '2026-12-10', 900)], KEY, dois, [inc('t1', '2026-12-05', 1800)]);
  assert.equal(r[1].received, undefined, 'com dois empregos, o lançamento do primeiro não cobre o segundo');
});
test('salário de novembro pago em dezembro (Já caiu) não cobre a previsão de dezembro', () => {
  const f = [{id: 'f1', category: 'salario', received: {'2026-11': 1800}, salary: {months: {'2026-11': {date: '2026-12-02'}}}}];
  const o = assumeManualSalary([occ('f1', '2026-12-05', 1800)], KEY, f, [inc('t1', '2026-12-02', 1800)]);
  assert.equal(o[0].received, undefined);
});
test('com dois empregos e um lançamento, cobre a previsão de valor mais parecido', () => {
  const f = [{id: 'a', category: 'salario', received: {}}, {id: 'b', category: 'salario', received: {}}];
  const o = assumeManualSalary([occ('a', '2026-12-05', 3000), occ('b', '2026-12-05', 900)], KEY, f, [inc('t', '2026-12-04', 910)]);
  assert.deepEqual(o.map(x => x.received), [undefined, 910]);
});
test('13º, férias e estorno não contam como salário', () => {
  const f = [{id: 'f1', category: 'salario', received: {}}];
  const um = d => assumeManualSalary([occ('f1', '2026-12-05', 1800)], KEY, f, [d])[0].received;
  assert.equal(um(inc('x', '2026-12-05', 900, {category: 'outros_receita', description: '13º salário · 1ª parcela'})), undefined);
  assert.equal(um(inc('y', '2026-12-05', 900, {refund: true})), undefined);
  assert.equal(um(inc('z', '2026-12-05', 1800, {category: 'outros_receita', description: 'Salário de dezembro'})), 1800, 'descrição “salário” em outra categoria vale');
});

test('ganho com o mesmo valor da previsão vale mesmo com outra categoria e descrição', () => {
  const f = [{id: 'f1', category: 'salario', received: {}}];
  const o = assumeManualSalary([occ('f1', '2026-12-05', 1830.62)], KEY, f, [inc('t', '2026-12-05', 1830.62, {category: 'recebimento', description: 'Pix da empresa'})]);
  assert.equal(o[0].received, 1830.62);
  const outro = assumeManualSalary([occ('f1', '2026-12-05', 1830.62)], KEY, f, [inc('t', '2026-12-05', 1800, {category: 'recebimento', description: 'Pix'})]);
  assert.equal(outro[0].received, undefined, 'valor diferente e sem a palavra salário: não é adotado');
});
