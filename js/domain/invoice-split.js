/*
 * De quem é o que ainda falta numa fatura, e quanto as outras pessoas ainda vão devolver.
 *
 * Regra do que é meu: o que a pessoa paga da fatura (adiantamento ou pagamento em parte) abate PRIMEIRO a parte dela;
 * o que passar disso abate a parte das outras pessoas. Se ela disser que o dinheiro era das outras pessoas
 * (covers: 'others'), a parte dela continua inteira até o que falta.
 *
 * Regra do que volta: a parte das outras pessoas nas faturas, tirando o que já ENTROU numa conta (já está no saldo;
 * contar de novo inflaria o “se te devolverem”) e as parcelas que a pessoa marcou como já devolvidas pelas faturas
 * (fromInvoices sem `auto`: a própria pessoa escolheu “já me devolveu essas parcelas”): é dinheiro que já voltou, não uma cobrança que falta.
 * O que o app marca sozinho como recebido (auto) é só uma suposição dele e continua contando.
 * Recebimento avulso sem conta (dinheiro em mãos) não muda o saldo, então continua contando. Quem não vai devolver não entra.
 * Pagamento desfeito não conta.
 */
import * as Cards from './cards.js';
import {myShare, othersShare, isForOther} from './transactions.js';
import {money, sumMoney} from './money.js';

function clamp(v, max){ return money(Math.max(0, Math.min(max, v))); }

// Compras que ainda pesam na fatura (sem as parcelas acertadas antes do cadastro).
function liveItems(list, card, key){
  return Cards.invoiceItems(list, card, key).filter(function(t){ return !(t.installment && t.installment.settled); });
}
// Quanto os pagamentos adiantados abatem da minha parte (os marcados como dinheiro de outras pessoas não abatem).
function paidTowardMine(card, key, since){
  return sumMoney(Cards.invoiceAdvances(card, key).filter(function(a){ return a.covers !== 'others' && (since === undefined || Number(a.createdAt) >= since); }),
    function(a){ return a.amount; });
}
// Que fração do saldo levado de uma fatura paga em parte é minha (0 a 1).
function carriedMineFraction(list, card, from){
  var p = Cards.partialPayment(card, from);
  if (!p || !(Number(p.rest) > 0)) return 1;
  var before = clamp(invoiceMineTotal(list, card, from) - paidTowardMine(card, from), money(Number(p.rest) + (Number(p.amount) || 0)));
  var rest = p.covers === 'others' ? Math.min(Number(p.rest), before) : Math.min(Number(p.rest), Math.max(0, before - (Number(p.amount) || 0)));
  return rest / Number(p.rest);
}
// Minha parte do saldo que veio de faturas anteriores.
export function carryMine(list, card, key){
  return money(sumMoney(Cards.carryIns(card, key), function(c){ return money(c.amount * carriedMineFraction(list, card, c.from)); }));
}
// Minha parte de tudo o que pesa na fatura (compras mais a minha fração do saldo anterior), antes dos pagamentos.
export function invoiceMineTotal(list, card, key){
  return money(sumMoney(liveItems(list, card, key), myShare) + carryMine(list, card, key));
}
// Quanto do que ainda falta pagar da fatura é meu.
export function invoiceLeftMine(list, card, key){
  var left = Cards.invoiceLeft(list, card, key);
  if (!(left > 0)) return 0;
  var snap = Cards.invoicePaidSnapshot(card, key);
  if (snap){   // fatura já paga em que chegaram compras novas: conta só o que chegou depois
    var newer = liveItems(list, card, key).filter(function(t){ return Number(t.createdAt) > Number(snap.at); });
    return newer.length ? clamp(sumMoney(newer, myShare) - paidTowardMine(card, key, Number(snap.at)), left) : clamp(invoiceMineTotal(list, card, key), left);
  }
  return clamp(invoiceMineTotal(list, card, key) - paidTowardMine(card, key), left);
}

// Partes de outras pessoas num lançamento: [{id (do “A receber”), amount}].
function otherParts(t){
  var total = othersShare(t);
  if (!total) return [];
  if (isForOther(t)) return [{id: t.forOther && t.forOther.receivableId, amount: total}];
  var people = (t.split && t.split.people) || [], sum = people.reduce(function(s, p){ return s + (Number(p.amount) || 0); }, 0);
  if (!(sum > 0)) return [{id: null, amount: total}];
  return people.map(function(p){ return {id: p.receivableId, amount: money(total * (Number(p.amount) || 0) / sum)}; });
}
// Quanto de um “A receber” ainda não está no saldo das contas.
function notInAccounts(r){
  if (r.forgiven) return 0;
  var entered = sumMoney((r.payments || []).filter(function(p){ return !p.undone && (p.accountId || (p.fromInvoices && !p.auto)); }), function(p){ return p.amount; });
  return money(Math.max(0, (Number(r.totalAmount) || 0) - entered));
}
// Quanto das outras pessoas, nas faturas `pending` ([{card, key}]), ainda não está no saldo das contas.
// later: as faturas ainda não pagas de meses seguintes ([{card, key}]); o que se refere a elas não entra.
export function othersOwedBack(list, receivables, pending, later){
  var owed = othersOwedList(list, receivables, pending, later);
  return money(Math.max(0, sumMoney(owed, function(o){ return o.amount; })));
}
// Mesma conta, por pessoa: [{id, person, amount}] do maior para o menor (id null = parte sem pessoa ligada). A soma é o othersOwedBack.
export function othersOwedList(list, receivables, pending, later){
  var byId = {}, loose = 0;
  (receivables || []).forEach(function(r){ byId[r.id] = r; });
  var acc = {};
  (pending || []).forEach(function(x){
    liveItems(list, x.card, x.key).forEach(function(t){
      otherParts(t).forEach(function(p){
        if (!p.id || !byId[p.id]){ loose += p.amount; return; }
        (acc[p.id] = acc[p.id] || {now: 0, later: 0}).now += p.amount;
      });
    });
    // Saldo de fatura anterior que era de outras pessoas (pagamento em parte).
    loose += money(Cards.carryTotal(x.card, x.key) - carryMine(list, x.card, x.key));
  });
  (later || []).forEach(function(x){
    liveItems(list, x.card, x.key).forEach(function(t){
      otherParts(t).forEach(function(p){ if (p.id && acc[p.id]) acc[p.id].later += p.amount; });
    });
  });
  var out = Object.keys(acc).map(function(id){
    return {id: id, person: byId[id].person || byId[id].name || 'Sem nome', amount: money(Math.max(0, Math.min(acc[id].now, notInAccounts(byId[id]) - acc[id].later)))};
  }).filter(function(o){ return o.amount > 0.004; });
  if (loose > 0.004) out.push({id: null, person: 'Sem pessoa ligada', amount: money(loose)});
  return out.sort(function(x, y){ return y.amount - x.amount; });
}
