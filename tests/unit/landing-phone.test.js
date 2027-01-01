// O celular da página inicial mostra dinheiro: as contas da demonstração precisam fechar, e o HTML precisa trazer o estado final.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SPEND, BILLS, DAYS, LIMIT, BEFORE, AFTER, perDay} from '../../js/ui/landing-phone.js';
import {fmtMoney} from '../../js/domain/money.js';

test('o gasto da demonstração muda todos os números pelo mesmo valor', () => {
  assert.equal(BEFORE.balance - AFTER.balance, SPEND);
  assert.equal(AFTER.spent - BEFORE.spent, SPEND);
  assert.equal(BEFORE.free - AFTER.free, SPEND);
  assert.equal(AFTER.food - BEFORE.food, SPEND);
  for (const s of [BEFORE, AFTER]){
    assert.equal(s.balance - BILLS, s.free, 'livre = saldo menos contas a pagar');
    assert.equal(s.free % DAYS, 0, 'por dia dá um número redondo');
    assert.ok(s.food < s.spent && s.food < LIMIT);
  }
});

test('o index.html já traz o celular no estado final (sem JavaScript e com menos movimento)', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8').replaceAll('&nbsp;', '\u00a0');
  const has = (key, text) => assert.ok(html.includes(`data-lp="${key}">${text}<`), key + ' deveria ser ' + text);
  has('balance', fmtMoney(AFTER.balance)); has('spent', fmtMoney(AFTER.spent)); has('free', fmtMoney(AFTER.free));
  has('day', perDay(AFTER.free)); has('day2', perDay(AFTER.free)); has('left', 'Sobram ' + fmtMoney(LIMIT - AFTER.food));
});
