import test from 'node:test';
import assert from 'node:assert/strict';
import {invoiceLeftMine, invoiceMineTotal, carryMine, othersOwedBack} from '../../js/domain/invoice-split.js';
import {invoiceLeft} from '../../js/domain/cards.js';

const KEY = '2026-12';
const base = {id: 'c1', name: 'Inter', closingDay: 5, dueDay: 12, limit: 9000};
const buy = (id, amount, extra) => Object.assign({id, type: 'expense', paymentMethod: 'cartao', cardId: 'c1', amount, date: '2026-12-01', invoiceKey: KEY, createdAt: 1}, extra || {});
// Minha: 1.233,58. De outra pessoa: 1.813,40.
const list = [buy('t1', 1233.58), buy('t2', 1813.40, {forOther: {person: 'Gessi', receivableId: 'r1'}})];
// into: o que já entrou numa conta.
const recv = (into) => [{id: 'r1', person: 'Gessi', totalAmount: 1813.40, receivedAmount: into || 0, payments: into ? [{amount: into, accountId: 'a1'}] : []}];
const adv = (amount, extra) => Object.assign({}, base, {invoiceAdvances: {[KEY]: [Object.assign({id: 'a', amount, createdAt: 5}, extra || {})]}});

test('sem pagamento, falta de mim a minha parte', () => {
  assert.equal(invoiceLeftMine(list, base, KEY), 1233.58);
});
test('pagar abate primeiro a minha parte', () => {
  const c = adv(1233.58);
  assert.equal(invoiceLeft(list, c, KEY), 1813.40);
  assert.equal(invoiceLeftMine(list, c, KEY), 0, 'paguei a minha parte: não falta nada meu');
  assert.equal(invoiceLeftMine(list, adv(1000), KEY), 233.58);
  assert.equal(invoiceLeftMine(list, adv(2000), KEY), 0, 'passou da minha parte: o resto abate a das outras pessoas');
});
test('dinheiro de outras pessoas não abate a minha parte', () => {
  const c = adv(1000, {covers: 'others'});
  assert.equal(invoiceLeftMine(list, c, KEY), 1233.58);
  assert.equal(invoiceLeftMine(list, adv(2500, {covers: 'others'}), KEY), 546.98, 'nunca mais do que falta');
});
test('o que volta: não conta de novo o que já entrou numa conta', () => {
  const pending = [{card: base, key: KEY}];
  assert.equal(othersOwedBack(list, recv(0), pending, []), 1813.40);
  assert.equal(othersOwedBack(list, recv(1000), pending, []), 813.40);
  assert.equal(othersOwedBack(list, recv(1813.40), pending, []), 0);
  assert.equal(othersOwedBack(list, [], pending, []), 1813.40, 'sem “A receber” ligado, vale a parte da compra');
  const cash = [{id: 'r1', totalAmount: 1813.40, receivedAmount: 1813.40, payments: [{amount: 1813.40, accountId: null}]}];
  assert.equal(othersOwedBack(list, cash, pending, []), 1813.40, 'recebido avulso sem conta (dinheiro em mãos) não mudou o saldo: continua contando');
  const auto = [{id: 'r1', totalAmount: 1813.40, receivedAmount: 1813.40, payments: [{amount: 1813.40, accountId: null, fromInvoices: true, auto: true}]}];
  assert.equal(othersOwedBack(list, auto, pending, []), 1813.40, 'marcado sozinho pelas faturas é só suposição do app: continua contando');
  const viaInvoices = [{id: 'r1', totalAmount: 1813.40, receivedAmount: 1813.40, payments: [{amount: 1813.40, accountId: null, fromInvoices: true}]}];
  assert.equal(othersOwedBack(list, viaInvoices, pending, []), 0, 'a pessoa marcou “já me devolveu essas parcelas”: não é mais cobrança');
  const undone = [{id: 'r1', totalAmount: 1813.40, receivedAmount: 0, payments: [{amount: 1813.40, accountId: 'a1', undone: '2026-12-02'}]}];
  assert.equal(othersOwedBack(list, undone, pending, []), 1813.40, 'pagamento desfeito não conta');
  assert.equal(othersOwedBack(list, [Object.assign(recv(0)[0], {forgiven: true})], pending, []), 0, 'quem não vai devolver não entra');
});
test('parcelas de meses seguintes não entram no que volta deste mês', () => {
  const parcels = [
    buy('p1', 100, {forOther: {person: 'Gessi', receivableId: 'r2'}}),
    buy('p2', 100, {forOther: {person: 'Gessi', receivableId: 'r2'}, invoiceKey: '2027-01', date: '2027-01-01'})
  ];
  const r = (got) => [{id: 'r2', totalAmount: 200, receivedAmount: got, installments: 2, payments: got ? [{amount: got, accountId: 'a1'}] : []}];
  const pending = [{card: base, key: KEY}], later = [{card: base, key: '2027-01'}];
  assert.equal(othersOwedBack(parcels, r(0), pending, later), 100);
  assert.equal(othersOwedBack(parcels, r(100), pending, later), 0, 'a parcela deste mês já voltou');
  assert.equal(othersOwedBack(parcels, r(40), pending, later), 60);
});
test('compra dividida: cada parte com o seu “A receber”', () => {
  const split = [buy('s1', 300, {split: {total: 300, mine: 100, people: [{person: 'A', receivableId: 'ra', amount: 100}, {person: 'B', receivableId: 'rb', amount: 100}]}})];
  const rs = [{id: 'ra', totalAmount: 100, receivedAmount: 100, payments: [{amount: 100, accountId: 'a1'}]}, {id: 'rb', totalAmount: 100, receivedAmount: 0}];
  assert.equal(invoiceMineTotal(split, base, KEY), 100);
  assert.equal(othersOwedBack(split, rs, [{card: base, key: KEY}], []), 100);
});
test('saldo levado de uma fatura paga em parte: só a parte que não paguei da minha segue como minha', () => {
  const c = Object.assign({}, base, {paidInvoices: [KEY], invoicePayments: {[KEY]: {mode: 'aberto', amount: 1233.58, rest: 1813.40, total: 3046.98}}});
  assert.equal(carryMine(list, c, '2027-01'), 0, 'paguei o que era meu: o que seguiu é das outras pessoas');
  assert.equal(invoiceLeftMine(list, c, '2027-01'), 0);
  const d = Object.assign({}, base, {paidInvoices: [KEY], invoicePayments: {[KEY]: {mode: 'aberto', amount: 1000, rest: 2046.98, total: 3046.98}}});
  assert.equal(carryMine(list, d, '2027-01'), 233.58);
  assert.equal(invoiceLeftMine(list, d, '2027-01'), 233.58);
});
test('fatura paga que recebeu compra nova: o “meu” é o da compra nova', () => {
  const c = Object.assign({}, base, {paidInvoices: [KEY], invoicePaidDue: {[KEY]: {due: 3046.98, at: 10}}});
  const more = list.concat([buy('n1', 50, {createdAt: 20}), buy('n2', 70, {createdAt: 21, forOther: {person: 'Gessi', receivableId: 'r1'}})]);
  assert.equal(invoiceLeft(more, c, KEY), 120);
  assert.equal(invoiceLeftMine(more, c, KEY), 50);
});
