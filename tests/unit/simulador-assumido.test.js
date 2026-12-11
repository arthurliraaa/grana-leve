import test from 'node:test';
import assert from 'node:assert/strict';
import {debtOutflow} from '../../js/domain/simulate.js';
import {duplicateSalaryForecasts} from '../../js/domain/forecasts.js';

test('dívida com parcela mensal para de pesar quando acaba de ser paga', () => {
  const d = [{totalAmount: 312.91, paidAmount: 0, monthlyPayment: 78.22}];
  assert.equal(debtOutflow(d, 0), 0, 'este mês não entra (o mês atual vem do que falta pagar)');
  assert.equal(debtOutflow(d, 1), 78.22);
  assert.equal(debtOutflow(d, 4), 78.22);
  assert.equal(debtOutflow(d, 5), 0.03, 'a última parcela leva só o que sobra');
  assert.equal(debtOutflow(d, 6), 0);
  assert.equal(debtOutflow(d, 12), 0);
});
test('sem parcela mensal ou já quitada não pesa; várias dívidas somam', () => {
  assert.equal(debtOutflow([{totalAmount: 7500, paidAmount: 5000, monthlyPayment: 0}], 1), 0);
  assert.equal(debtOutflow([{totalAmount: 100, paidAmount: 100, monthlyPayment: 50}], 1), 0);
  assert.equal(debtOutflow([{totalAmount: 100, paidAmount: 0, monthlyPayment: 50}, {totalAmount: 90, paidAmount: 0, monthlyPayment: 30}], 2), 80);
  assert.equal(debtOutflow([{totalAmount: 100, paidAmount: 0, monthlyPayment: 50}, {totalAmount: 90, paidAmount: 0, monthlyPayment: 30}], 3), 30);
});
test('salário avulso junto de um plano de salário é apontado como repetido', () => {
  const plan = {id: 'p', category: 'salario', recurring: true, salary: {rule: {type: 'day', day: 5}}};
  const avulso = {id: 'a', category: 'salario', recurring: true, description: 'Salário'};
  assert.deepEqual(duplicateSalaryForecasts([plan, avulso]).map(f => f.id), ['a']);
  assert.deepEqual(duplicateSalaryForecasts([avulso]), [], 'sem plano não há repetição');
  assert.deepEqual(duplicateSalaryForecasts([plan, {id: 'b', category: 'outros_receita', recurring: true}]), []);
  assert.deepEqual(duplicateSalaryForecasts([plan, {id: 'c', category: 'salario', recurring: false}]), [], 'previsão de uma vez só não é o salário repetido');
});
