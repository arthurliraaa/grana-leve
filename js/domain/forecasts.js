// Previsões de entrada: {description, amount, date, recurring, received: {mês: valor}, salary?} (salary: ver salary-plan.js).
import {monthKeyOf, daysInMonth, pad2} from './dates.js';
import {payDate, amountFor} from './salary-plan.js';
import {money, sumMoney} from './money.js';

// Ganhos fixos que a pessoa já recebeu antes naquele mês: o salário previsto do mês fica menor (não contar duas vezes).
function receivedBefore(plan, key){ return sumMoney(((plan.paid || {})[key] || []).filter(function(p){ return !p.varies; }), function(p){ return p.amount; }); }

// Uma previsão pode ser única ou repetir todo mês. No mês com menos dias, cai no último dia.
export function forecastOccurrences(forecasts, key){
  var out = [];
  forecasts.forEach(function(f){
    var fKey = monthKeyOf(f.date);
    var applies = f.recurring ? fKey <= key : fKey === key;
    if (!applies) return;
    var day = Math.min(Number(f.date.slice(8,10)), daysInMonth(Number(key.slice(0,4)), Number(key.slice(5,7))-1));
    // Previsão do salário (f.salary): a data segue a regra (dia do mês ou enésimo dia útil) e o valor segue os reajustes.
    var plan = f.salary && f.salary.rule ? f.salary : null;
    out.push({f: plan ? Object.assign({}, f, {amount: money(Math.max(0, amountFor(plan, key, f.amount) - receivedBefore(plan, key)))}) : f, date: plan ? payDate(plan.rule, key) : key + '-' + pad2(day), received: (f.received || {})[key]});
  });
  return out.sort(function(a,b){ return a.date.localeCompare(b.date); });
}

// Salário que a pessoa já lançou à mão: sem marcar a previsão, o mesmo dinheiro aparecia como “já entrou” e como “ainda vai entrar”.
// Conta os ganhos de salário do mês (categoria salário, ou “salário” na descrição, sem 13º e férias) que NENHUMA previsão já
// reconhece como recebida; cada um desses cobre uma previsão de salário pendente (a mais próxima da data, na ordem). Só muda a
// visão (received); nada é gravado. Salário registrado pelo “Já caiu” já está em received e não é contado de novo.
function isSalaryIncome(t){
  if (t.type !== 'income' || t.refund || t.receivableId || t.reversal) return false;
  return t.category === 'salario' || (/sal[aá]rio/i.test(t.description || '') && !/13|d[ée]cimo|f[ée]rias/i.test(t.description || ''));
}
// Mês do lançamento que uma marca de recebido representa: o do dia em que caiu (se foi registrado pelo “Já caiu”), senão o do próprio mês.
function receivedMonth(f, key){
  var m = f.salary && f.salary.months && f.salary.months[key];
  return m && m.date ? monthKeyOf(m.date) : key;
}
export function assumeManualSalary(occs, key, forecasts, transactions){
  // Também vale um ganho do mês com o MESMO valor (no centavo) de uma previsão de salário pendente, mesmo com outra categoria ou
  // descrição (quem anotou como “recebimento” ou “pagamento”).
  var sameAmount = occs.filter(function(o){ return o.f.category === 'salario' && o.received === undefined; }).map(function(o){ return Math.round(Number(o.f.amount) * 100); });
  var txs = (transactions || []).filter(function(t){
    if (monthKeyOf(t.date) !== key) return false;
    return isSalaryIncome(t) || (t.type === 'income' && !t.refund && !t.receivableId && !t.reversal && sameAmount.indexOf(Math.round(Number(t.amount) * 100)) >= 0);
  });
  if (!txs.length) return occs;
  var accounted = 0;
  forecasts.forEach(function(f){
    if (f.category !== 'salario') return;
    Object.keys(f.received || {}).forEach(function(k2){ if (receivedMonth(f, k2) === key) accounted++; });
  });
  var free = txs.length - accounted;
  if (free <= 0) return occs;
  var pending = occs.filter(function(o){ return o.f.category === 'salario' && o.received === undefined; }), taken = [], usedTx = [];
  // Os pares mais parecidos (valor do lançamento × valor previsto) primeiro, até cobrir `free` previsões.
  var pairs = [];
  pending.forEach(function(o){ txs.forEach(function(t){ pairs.push({o: o, t: t, diff: Math.abs(Number(t.amount) - Number(o.f.amount))}); }); });
  pairs.sort(function(a, b){ return a.diff - b.diff; });
  pairs.forEach(function(p){
    if (taken.length >= free || usedTx.indexOf(p.t) >= 0 || taken.some(function(x){ return x.o === p.o; })) return;
    usedTx.push(p.t); taken.push({o: p.o, amount: money(p.t.amount)});
  });
  return occs.map(function(o){
    var hit = taken.filter(function(x){ return x.o === o; })[0];
    return hit ? Object.assign({}, o, {received: hit.amount, manual: true}) : o;
  });
}

// Salário previsto repetido: uma previsão de salário avulsa (sem o plano de “Meu salário”) quando já existe um plano de salário. As duas
// somam nos ganhos futuros (e a avulsa fica “esperada” mesmo com o salário já recebido pelo plano). Devolve as avulsas, para a tela avisar.
export function duplicateSalaryForecasts(forecasts){
  var planned = (forecasts || []).filter(function(f){ return f.category === 'salario' && f.salary && f.salary.rule; });
  if (!planned.length) return [];
  return forecasts.filter(function(f){ return f.category === 'salario' && !(f.salary && f.salary.rule) && !f.benefit && f.recurring; });
}
