import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, parseAmount} from '../../js/domain/parser.js';

const today = new Date(2026, 9, 8); // 08/10/2026

test('valores em formatos brasileiros', () => {
  assert.equal(parseAmount('gastei 32,50').value, 32.5);
  assert.equal(parseAmount('recebi 1.500,00').value, 1500);
  assert.equal(parseAmount('2 mil').value, 2000);
  assert.equal(parseAmount('R$ 40').value, 40);
  assert.equal(parseAmount('sem valor'), null);
});

test('vários itens na mesma frase, com categoria', () => {
  const r = parse('gastei 30 no mercado e 20 no uber', {today});
  assert.equal(r.items.length, 2);
  assert.deepEqual(r.items.map(i => [i.type, i.amount, i.category]), [['expense', 30, 'alimentacao'], ['expense', 20, 'transporte']]);
});

test('ganho, datas relativas e vírgula decimal', () => {
  let r = parse('recebi 1.500 de salário ontem', {today});
  assert.deepEqual([r.items[0].type, r.items[0].amount, r.items[0].category, r.items[0].date], ['income', 1500, 'salario', '2026-10-07']);
  r = parse('paguei 32,50 de luz dia 3', {today});
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].amount, 32.5);
  assert.equal(r.items[0].date, '2026-10-03');
  r = parse('gastei 10 no almoço dia 20', {today}); // dia 20 ainda não chegou: mês passado
  assert.equal(r.items[0].date, '2026-09-20');
});

test('cartão e parcelas', () => {
  let r = parse('comprei um tênis de 300 em 3x no cartão', {today});
  assert.equal(r.items[0].paymentMethod, 'cartao');
  assert.equal(r.items[0].installments, 3);
  assert.equal(r.items[0].amount, 300);
  r = parse('comprei celular 10x de 150', {today});
  assert.equal(r.items[0].amount, 1500);
  assert.equal(r.items[0].installments, 10);
});

test('o que não foi reconhecido fica marcado para revisão', () => {
  const r = parse('gastei 45 na lojinha', {today});
  assert.equal(r.items[0].category, 'outros');
  assert.equal(r.items[0].recognized.category, false);
  assert.equal(r.items[0].recognized.payment, false);
  assert.equal(r.items[0].recognized.date, false);
  const ok = parse('gastei 30 no mercado no pix hoje', {today});
  assert.deepEqual(ok.items[0].recognized, {category: true, payment: true, date: true, type: true});
});

test('respostas sem lançamento e mensagens de erro', () => {
  assert.deepEqual(parse('não, nada', {today}), {nothing: true});
  assert.ok(parse('', {today}).error);
  assert.ok(parse('fui ao mercado', {today}).error);
});

test('item sem verbo herda o tipo da frase e não fica marcado; frase sem verbo fica', () => {
  const r = parse('gastei 30 no mercado e 45 na lojinha', {today});
  assert.equal(r.items[1].type, 'expense');
  assert.equal(r.items[1].recognized.type, true);
  assert.equal(parse('45 na lojinha', {today}).items[0].recognized.type, false);
});

test('"dia 31"/"dia 30" quando o mês passado não tem esse dia: último mês que tem, como suposto (A2-11)', () => {
  const mar5 = new Date(2026, 2, 5), may10 = new Date(2026, 4, 10);
  let it = parse('gastei 50 dia 31', {today: mar5}).items[0];
  assert.equal(it.date, '2026-01-31');
  assert.equal(it.recognized.date, false, 'a revisão chama atenção para a data');
  it = parse('gastei 50 dia 30', {today: mar5}).items[0];
  assert.deepEqual([it.date, it.recognized.date], ['2026-01-30', false]);
  it = parse('gastei 50 dia 31', {today: may10}).items[0];
  assert.deepEqual([it.date, it.recognized.date], ['2026-03-31', false]);
  // Casos normais continuam reconhecidos.
  it = parse('gastei 50 dia 30', {today: new Date(2026, 1, 28)}).items[0];
  assert.deepEqual([it.date, it.recognized.date], ['2026-01-30', true], 'em 28/02, dia 30 é janeiro (mês passado tem o dia)');
  it = parse('gastei 50 dia 31', {today: new Date(2026, 2, 31)}).items[0];
  assert.deepEqual([it.date, it.recognized.date], ['2026-03-31', true]);
  it = parse('gastei 50 dia 5', {today: mar5}).items[0];
  assert.deepEqual([it.date, it.recognized.date], ['2026-03-05', true]);
  // Data dita só uma vez na frase vale para os outros itens, também como suposta.
  const two = parse('gastei 30 no mercado e 20 no uber dia 31', {today: mar5}).items;
  assert.deepEqual(two.map(i => [i.date, i.recognized.date]), [['2026-01-31', false], ['2026-01-31', false]]);
});

/* ---------- Texto copiado do banco (aviso de compra, Pix) ---------- */
test('aviso de compra: vale o número depois de R$, não o final do cartão', () => {
  const um = t => parse(t, {today}).items;
  let r = um('Compra aprovada no cartão final 1234 R$ 58,90 PADARIA SOL');
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].type, r[0].amount, r[0].category, r[0].paymentMethod, r[0].description], ['expense', 58.9, 'alimentacao', 'cartao', 'Padaria sol']);
  r = um('Compra de R$ 1.258,90 aprovada no cartão final 1234, LOJA DO ZE, em 05/10 às 14:22');
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].amount, r[0].date, r[0].description], [1258.9, '2026-10-05', 'Loja ze']);
  assert.equal(um('compra no cartão **** 4321 de 40 reais na farmácia')[0].amount, 40);
  assert.equal(um('Compra cartao final 9876 valor 35,00 UBER')[0].amount, 35);
});
test('Pix recebido é ganho; Pix enviado é gasto', () => {
  const um = t => parse(t, {today}).items[0];
  let r = um('Você recebeu um Pix de R$ 200,00 de Maria');
  assert.deepEqual([r.type, r.amount, r.description, r.recognized.type], ['income', 200, 'Maria', true]);
  assert.equal(um('Pix recebido: R$ 75,50 de João Silva').type, 'income');
  assert.equal(um('Transferência recebida no valor de R$ 300,00').type, 'income');
  r = um('Pix enviado no valor de R$ 45,00 para Carlos');
  assert.deepEqual([r.type, r.amount, r.paymentMethod, r.recognized.type], ['expense', 45, 'conta', true]);
  assert.equal(um('Você pagou R$ 20,00 para Mercado Bom').type, 'expense');
  assert.equal(um('João me pagou 50').type, 'income');
});
test('data escrita 05/10 vale; CPF, CNPJ e hora não viram valor', () => {
  const um = t => parse(t, {today}).items[0];
  assert.equal(um('gastei 30 no mercado em 05/10').date, '2026-10-05');
  assert.equal(um('gastei 30 no mercado em 25/12').date, '2025-12-25');
  assert.equal(um('paguei em 05/10 30 reais de luz').amount, 30);
  assert.equal(um('Pix enviado para 12.345.678/0001-90 R$ 80,00').amount, 80);
  assert.equal(um('pix enviado 123.456.789-00 de 80 reais').amount, 80);
  assert.equal(um('gastei 30 no mercado em 31/02').recognized.date, false);
});
