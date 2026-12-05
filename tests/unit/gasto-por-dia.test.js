import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyAllowance, daysUntil} from '../../js/domain/daily.js';

test('dias até o salário: o dia dele fica de fora e nunca dá zero', () => {
  assert.equal(daysUntil('2026-12-05', '2026-12-17'), 12);
  assert.equal(daysUntil('2026-12-31', '2027-01-05'), 5, 'vira o ano');
  assert.equal(daysUntil('2026-12-05', '2026-12-05'), 1);
});
test('sobra dividida pelos dias, arredondada para baixo', () => {
  const r = dailyAllowance({today: '2026-12-05', until: '2026-12-12', available: 1000, due: [{name: 'Luz', date: '2026-12-10', amount: 200}]});
  assert.equal(r.days, 7);
  assert.equal(r.free, 800);
  assert.equal(r.perDay, 114.28, '800 ÷ 7 = 114,2857…');
});
test('o que vence no dia do salário ou depois não entra; atrasado entra', () => {
  const r = dailyAllowance({today: '2026-12-05', until: '2026-12-12', available: 500, due: [
    {name: 'Atrasada', date: '2026-11-30', amount: 100}, {name: 'No dia', date: '2026-12-12', amount: 300}, {name: 'Depois', date: '2026-12-20', amount: 300}]});
  assert.deepEqual(r.due.map(d => d.name), ['Atrasada']);
  assert.equal(r.free, 400);
});
test('falta dinheiro: sem valor por dia, com o maior pagamento; a devolução aparece separada', () => {
  const due = [{name: 'Fatura Inter', date: '2026-12-08', amount: 1800}, {name: 'Fatura Nubank', date: '2026-12-10', amount: 500}];
  const r = dailyAllowance({today: '2026-12-05', until: '2026-12-15', available: 1000, due, owed: 1600});
  assert.equal(r.free, -1300);
  assert.equal(r.perDay, 0);
  assert.equal(r.freeBack, 300);
  assert.equal(r.perDayBack, 30);
  assert.equal(r.biggest.name, 'Fatura Inter');
});
