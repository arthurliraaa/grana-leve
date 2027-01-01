/*
 * Simulador: "se eu fizer isso, como ficam as minhas contas?". Compra (à vista, no cartão ou com o dinheiro de uma
 * meta), empréstimo/financiamento e gasto fixo. Nada é salvo ao simular; "Registrar de verdade" cria o lançamento,
 * a dívida ou a conta fixa, e (se for o caso) tira o dinheiro da meta.
 */
import {payPicker} from './pay-picker.js';
import {todayKey, monthKeyOf, monthBounds, monthLabelOf, shiftMonthKey, monthsBetween, validDateStr, formatDateBr} from '../domain/dates.js';
import {money, sumMoney, fmtMoney} from '../domain/money.js';
import {findById, sum} from '../domain/util.js';
import * as Cards from '../domain/cards.js';
import {invoiceLeftMine} from '../domain/invoice-split.js';
import * as Tx from '../domain/transactions.js';
import {isPersonal} from '../domain/transactions.js';
import {projectCash, firstRedMonth, splitInstallments, goalUseImpact, debtOutflow, debtOpenNow} from '../domain/simulate.js';
import {duplicateSalaryForecasts} from '../domain/forecasts.js';
import {Store} from '../data/store.js';
import {qs, qsa, escapeHtml, icon, optionsHtml, toast} from './dom.js';
import {wireTooltips} from './charts.js';
import {State, k, catLabel, catOptions, expenseCats, incomeCats, txForMonth, expenseCategoryTotals, budgetLimit, cardUsed, expandInstallments, forecastOccurrences, totalAccountsBalance} from './state.js';
import {billsDueIn, pendingBills} from './bills.js';
import {compactMoney, dashboardFigures, monthPayments} from './home-tab.js';
import {applyPayment, paymentOptions, fillSplitPair, installStepperHtml, splitHint} from './tx-list.js';
import {offGoalWarningHtml, goalMove} from './planning-tab.js';
import {renderAll, showTab} from './shell.js';
import {saveTransactions} from './tx-edit.js';
import {savedSalary} from './salary-calc.js';

var KINDS = [{id: 'compra', label: 'Compra'}, {id: 'ganho', label: 'Ganho'}, {id: 'emprestimo', label: 'Empréstimo ou financiamento'}, {id: 'fixo', label: 'Gasto fixo mensal'}];
var HORIZONS = [3, 6, 12];

// O que sai (a parte da pessoa) de faturas que vencem no mês `key`.
function invoicesMineDue(key){
  var tot = 0;
  State.cards.forEach(function(c){
    Cards.invoiceKeys(State.transactions, c).forEach(function(ik){
      if (Cards.invoiceDates(ik, c).due.slice(0, 7) !== key) return;
      tot += invoiceLeftMine(State.transactions, c, ik);
    });
  });
  return money(tot);
}
// Salário que a pessoa costuma receber: média dos últimos 3 meses em que ele entrou (precisa de pelo menos 2).
function salaryAverage(){
  var cur = monthBounds(0).key, vals = [];
  for (var i = 1; i <= 3; i++){
    var v = sumMoney(txForMonth(shiftMonthKey(cur, -i)).filter(function(t){ return t.type === 'income' && isPersonal(t) && !t.refund && t.category === 'salario'; }), function(t){ return Number(t.amount) || 0; });
    if (v > 0) vals.push(v);
  }
  if (vals.length >= 2) return money(sum(vals, function(v){ return v; }) / vals.length);
  // Ainda sem 2 meses de salário lançado: vale o líquido que a pessoa calculou (e guardou) na calculadora do salário.
  var calc = savedSalary();
  return calc ? money(calc.fixedNet) : 0;
}
// De onde vem o salário de costume: da média dos meses lançados ou do líquido calculado.
function salarySource(){
  var cur = monthBounds(0).key, n = 0;
  for (var i = 1; i <= 3; i++){ if (txForMonth(shiftMonthKey(cur, -i)).some(function(t){ return t.type === 'income' && isPersonal(t) && !t.refund && t.category === 'salario'; })) n++; }
  return n >= 2 ? 'average' : 'calc';
}
var billsOf = billsDueIn;   // contas fixas que pesam no mês (bills.js)
// Já assumido para cada mês (do atual em diante): o que sai e o que está previsto entrar. Com useSalary, entra também o
// salário de costume nos meses em que ainda não há salário previsto nem recebido. Cada linha traz o detalhe (parts e incList)
// para a tela mostrar de onde vem cada número.
function baselineMonths(n, useSalary){
  var salary = useSalary ? salaryAverage() : 0, curKey = monthBounds(0).key;
  var cur = monthBounds(0).key, rows = [], mp = monthPayments(), f = dashboardFigures();
  for (var i = 0; i < n; i++){
    var key = shiftMonthKey(cur, i), parts;
    if (i === 0){
      // Este mês: tudo o que ainda está em aberto. mp.left já traz faturas a pagar, contas fixas do mês pagas pela conta/dinheiro e gastos agendados
      // (só a sua parte: `leftMine`, o “dos quais são seus” do Início; o que outras pessoas ainda vão devolver não abate o que você paga agora); somam-se as contas fixas que ficaram de fora (atrasadas do mês passado e as do cartão, que pesam na fatura
      // que vence agora) e a parcela das dívidas que ainda não foi paga neste mês.
      var isCardBill = function(o){ return String(o.b.pay || '').indexOf('card:') === 0; };
      var extra = billsOf(key).filter(isCardBill).concat(pendingBills().filter(function(o){ return o.key < key && !isCardBill(o); }));
      parts = {invoices: Math.max(0, money(mp.leftMine)), bills: money(sumMoney(extra, function(o){ return o.amount; })), debts: debtOpenNow(State.debts, key), billNames: extra.map(function(o){ return o.b.name; }), now: true};
    }
    else { var bl = billsOf(key); parts = {invoices: invoicesMineDue(key), bills: money(sumMoney(bl, function(o){ return o.amount; })), debts: debtOutflow(State.debts, i), billNames: bl.map(function(o){ return o.b.name; })}; }
    var out = money(parts.invoices + parts.bills + parts.debts);
    var pending = forecastOccurrences(key).filter(function(o){ return o.received === undefined; });
    var inc = i === 0 ? f.expectedIncome : sumMoney(pending, function(o){ return o.f.amount; });
    var incList = pending.map(function(o){ return {name: o.f.description || 'Ganho previsto', amount: Number(o.f.amount) || 0}; });
    var hasSalary = pending.some(function(o){ return o.f.category === 'salario'; }) || (i === 0 && txForMonth(curKey).some(function(t){ return t.type === 'income' && t.category === 'salario' && isPersonal(t); }));
    var sal = salary > 0 && !hasSalary ? salary : 0;
    if (sal > 0) incList.push({name: 'Salário de costume', amount: sal});
    inc = money(inc + sal);
    rows.push({key: key, label: monthLabelOf(key).split(' de ')[0] + (i === 0 ? ' (este mês)' : ''), out: out, inc: inc, sal: sal, parts: parts, incList: incList});
  }
  return rows;
}

function payChoices(forFixed){
  var opts = paymentOptions().filter(function(o){ return o.id !== 'card:none' && o.id.indexOf('vale') !== 0; });
  if (!forFixed) State.goals.filter(function(g){ return !g.deletedAt && Number(g.currentAmount) > 0; }).forEach(function(g){
    opts.push({id: 'goal:' + g.id, label: 'Dinheiro da meta · ' + g.name + ' (' + fmtMoney(g.currentAmount) + ' guardados)'});
  });
  return opts;
}

function formHtml(actions){
  var cats = catOptions(expenseCats()), pays = payChoices(false);
  return '<div class="sim-body"><div class="sim-left card"><h3 class="sim-title">Simular gasto ou ganho</h3><div class="sim-kinds" role="group" aria-label="O que simular">' + KINDS.map(function(x, i){
      return '<label class="chip-radio"><input type="radio" name="kind" value="' + x.id + '"' + (i ? '' : ' checked') + '><span>' + x.label + '</span></label>'; }).join('') + '</div>' +
    '<div class="sim-grid">' +
      '<div class="field f-full"><label for="simName">Descrição</label><input id="simName" name="name" type="text" maxlength="50" placeholder="Ex: geladeira, viagem, financiamento"></div>' +
      '<div class="field" data-for="compra"><label for="simAmount">Valor total</label><span class="money-input"><span>R$</span><input id="simAmount" name="amount" type="text" data-money autocomplete="off" inputmode="decimal"></span></div>' +
      '<div class="field" data-for="compra,fixo"><label for="simCat">Categoria</label><select id="simCat" name="cat">' + optionsHtml(cats, (cats[0] || {}).id) + '</select></div>' +
      '<div class="field" data-for="compra"><label for="simPay">Pagar com</label><select id="simPay" name="pay">' + optionsHtml(pays, (pays.filter(function(p){ return p.id.indexOf('card:') === 0; })[0] || pays[0] || {}).id) + '</select></div>' +
      '<div class="field" data-for="compra"><label for="simDate">Data da compra</label><input id="simDate" name="date" type="date" min="1900-01-01" max="3000-12-31" value="' + todayKey() + '"></div>' +
      '<div class="field" data-for="compra" data-card><label for="simN">Em quantas parcelas</label>' + installStepperHtml('simN', 'n') + '</div>' +
      '<details class="more-options f-full" data-for="compra" id="simPay2Box"><summary><span>Pagar com mais de uma forma (ex.: dois cartões)</span><span class="opt">opcional</span></summary>' +
        '<div class="field"><label for="simAmount1">Quanto vai na primeira forma</label><span class="money-input"><span>R$</span><input id="simAmount1" name="amount1" type="text" data-money autocomplete="off" inputmode="decimal"></span></div>' +
        '<div class="field"><label for="simPay2">Segunda forma de pagamento</label><select id="simPay2" name="pay2">' + optionsHtml(pays.filter(function(p){ return p.id.indexOf('goal:') !== 0; }), (pays.filter(function(p){ return p.id.indexOf('card:') === 0; })[1] || pays[0] || {}).id) + '</select></div>' +
        '<div class="field"><label for="simAmount2">Quanto vai na segunda forma</label><span class="money-input"><span>R$</span><input id="simAmount2" name="amount2" type="text" data-money autocomplete="off" inputmode="decimal"></span><span class="field-hint tabular" id="simPay2Hint">Informe quanto vai em uma das formas: a outra recebe o que sobrar do total.</span></div>' +
        '<div class="field" data-card2><label for="simN2">Parcelas na segunda</label>' + installStepperHtml('simN2', 'n2') + '</div>' +
      '</details>' +
      '<div class="field" data-for="ganho"><label for="simIncAmount">Valor do ganho</label><span class="money-input"><span>R$</span><input id="simIncAmount" name="incamount" type="text" data-money autocomplete="off" inputmode="decimal"></span><button type="button" class="linklike sal-link" data-salary-calc="simIncAmount">É salário? Calcular o líquido</button></div>' +
      '<div class="field" data-for="ganho"><label for="simIncFreq">Com que frequência</label><select id="simIncFreq" name="incfreq"><option value="once">Uma vez só (ex.: bônus, venda)</option><option value="monthly">Todo mês (ex.: aumento, novo trabalho)</option></select></div>' +
      '<div class="field" data-for="ganho"><label for="simIncStart">Começa a receber</label><select id="simIncStart" name="incstart"><option value="0">Neste mês</option><option value="1" selected>No mês que vem</option></select></div>' +
      '<div class="field" data-for="ganho"><label for="simIncAcc">Entra em</label><select id="simIncAcc" name="incacc">' + optionsHtml(State.accounts.map(function(a){ return {id: a.id, label: a.name}; }).concat([{id: '', label: 'Dinheiro (fora das contas)'}]), (State.accounts[0] || {id: ''}).id) + '</select></div>' +
      '<div class="field" data-for="emprestimo"><label for="simRecv">Dinheiro que entra na conta <span class="opt">(opcional)</span></label><span class="money-input"><span>R$</span><input id="simRecv" name="recv" type="text" data-money autocomplete="off" inputmode="decimal"></span></div>' +
      '<div class="field" data-for="emprestimo"><label for="simParcels">Número de parcelas</label><input id="simParcels" name="parcels" type="number" min="1" max="120" step="1" value="12"></div>' +
      '<div class="field" data-for="emprestimo"><label for="simParcel">Valor de cada parcela</label><span class="money-input"><span>R$</span><input id="simParcel" name="parcel" type="text" data-money autocomplete="off" inputmode="decimal"></span><span class="field-hint">Já com juros, como o banco informou. A 1ª parcela cai no mês que vem.</span></div>' +
      '<div class="field" data-for="fixo"><label for="simMonthly">Valor por mês</label><span class="money-input"><span>R$</span><input id="simMonthly" name="monthly" type="text" data-money autocomplete="off" inputmode="decimal"></span></div>' +
      '<div class="field" data-for="fixo"><label for="simDay">Dia do mês</label><input id="simDay" name="day" type="number" min="1" max="31" step="1" value="5"></div>' +
      '<div class="field" data-for="fixo"><label for="simStart">Começa</label><select id="simStart" name="start"><option value="0">Neste mês</option><option value="1" selected>No mês que vem</option></select></div>' +
      '<div class="field" data-for="fixo"><label for="simFixPay">Paga com</label><select id="simFixPay" name="fixpay">' + optionsHtml(payChoices(true), (payChoices(true)[0] || {}).id) + '</select></div>' +
    '</div>' +
    '<div class="sim-goal" data-goalbox hidden>' +
      '<fieldset class="radio-group"><legend>Esse dinheiro é para quê?</legend>' +
        '<label class="check"><input type="radio" name="purpose" value="meta" checked> Para o objetivo da meta (ex.: pagar a viagem)</label>' +
        '<label class="check"><input type="radio" name="purpose" value="outro"> Para outra coisa (fora do objetivo)</label></fieldset>' +
      '<fieldset class="radio-group"><legend>Ao registrar</legend>' +
        '<label class="check"><input type="radio" name="gmode" value="lancar" checked> Lançar o gasto no Extrato e tirar da meta</label>' +
        '<label class="check"><input type="radio" name="gmode" value="so"> Só tirar da meta (sem lançar gasto)</label></fieldset>' +
    '</div>' +
    '<div class="sim-hz"><span>Olhar os próximos</span>' + HORIZONS.map(function(h){ return '<label class="chip-radio"><input type="radio" name="hz" value="' + h + '"' + (h === 6 ? ' checked' : '') + '><span>' + h + ' meses</span></label>'; }).join('') + '</div>' +
    '<label class="check sim-sal"><input type="checkbox" name="carry"> Somar o que sobra (ou falta) de um mês no seguinte</label>' +
    (salaryAverage() > 0 ? '<label class="check sim-sal"><input type="checkbox" name="usesal" checked> Considerar o meu salário nos próximos meses (cerca de ' + fmtMoney(salaryAverage()) + ' por mês, ' + (salarySource() === 'calc' ? 'o líquido que você calculou na calculadora do salário' : 'a média dos últimos meses') + ')</label>' : '') +
    (actions || '') + '</div><div id="simResult" class="sim-result card" aria-live="polite"></div></div>';
}

// Lê o formulário e calcula tudo. Devolve também o texto de erro (quando falta algo) para o registro.
function readForm(form){
  var v = function(n){ return form.elements[n] ? form.elements[n].value : ''; };
  var kind = (qs('input[name=kind]:checked', form) || {}).value || 'compra';
  var hz = Number((qs('input[name=hz]:checked', form) || {}).value) || 6;
  var s = {kind: kind, hz: hz, usesal: !!(form.elements.usesal && form.elements.usesal.checked), carry: !!(form.elements.carry && form.elements.carry.checked), name: v('name').trim(), cat: v('cat'), notes: [], warns: [], adds: {}, inflowNow: 0, error: ''};
  if (kind === 'compra'){
    s.amount = money(v('amount')); s.pay = v('pay'); s.date = v('date') || todayKey();
    s.isCard = s.pay.indexOf('card:') === 0; s.isGoal = s.pay.indexOf('goal:') === 0;
    s.n = s.isCard ? Tx.clampInstall(v('n')) : 1;
    s.purpose = (qs('input[name=purpose]:checked', form) || {}).value || 'meta'; s.gmode = (qs('input[name=gmode]:checked', form) || {}).value || 'lancar';
    // Segunda forma de pagamento (ex.: a compra passada em dois cartões): o valor dela sai do total e a primeira forma fica com o resto.
    s.amount2 = money(v('amount2')); s.pay2 = v('pay2'); s.isCard2 = s.pay2.indexOf('card:') === 0; s.n2 = s.isCard2 ? Tx.clampInstall(v('n2')) : 1;
    s.legs = s.amount2 > 0 ? [{pay: s.pay, amount: money(s.amount - s.amount2), n: s.n}, {pay: s.pay2, amount: s.amount2, n: s.n2}] : [{pay: s.pay, amount: s.amount, n: s.n}];
    if (!(s.amount > 0)) s.error = 'Informe o valor da compra.'; else if (!validDateStr(s.date)) s.error = 'Use uma data entre 1900 e 3000.';
    else if (s.amount2 > 0 && (s.isGoal || !s.pay2)) s.error = 'Dinheiro de meta não combina com duas formas de pagamento.';
    else if (s.amount2 > 0 && !(s.amount2 < s.amount)) s.error = 'A segunda forma precisa ser menor que o valor total da compra.';
  } else if (kind === 'ganho'){
    s.amount = money(v('incamount')); s.freq = v('incfreq') || 'once'; s.start = Number(v('incstart')) || 0; s.acc = v('incacc');
    if (!(s.amount > 0)) s.error = 'Informe o valor do ganho.'; else if (!s.name) s.error = 'Dê um nome ao ganho.';
  } else if (kind === 'emprestimo'){
    s.recv = money(v('recv')); s.parcels = Math.max(1, Math.round(Number(v('parcels')) || 0)); s.parcel = money(v('parcel'));
    if (!(s.parcel > 0)) s.error = 'Informe o valor de cada parcela.'; else if (!s.name) s.error = 'Dê um nome ao empréstimo.';
  } else {
    s.monthly = money(v('monthly')); s.pay = v('fixpay'); s.day = Math.round(Number(v('day')) || 0); s.start = Number(v('start')) || 0;
    if (!(s.monthly > 0)) s.error = 'Informe o valor por mês.'; else if (!s.name) s.error = 'Dê um nome ao gasto.'; else if (!(s.day >= 1 && s.day <= 31)) s.error = 'O dia vai de 1 a 31.';
  }
  return s;
}
function monthsFromNow(key){ return monthsBetween(monthBounds(0).key, key); }

function compute(s){
  var cur = monthBounds(0), today = todayKey(), adds = s.adds, notes = s.notes, warns = s.warns;
  if (s.error) return null;
  if (s.kind === 'compra'){
    if (s.isGoal){
      var g = findById(State.goals, s.pay.slice(5)), imp = goalUseImpact(g, s.amount, today);
      s.goal = g; s.goalShort = imp.shortfall;
      notes.push('Sai do que você guardou em “' + escapeHtml(g.name) + '”: de ' + fmtMoney(imp.current) + ' fica ' + fmtMoney(imp.after) + (imp.hasTarget ? ' (' + imp.pctBefore + '% → ' + imp.pctAfter + '% do alvo)' : '') + '. As contas do banco não mudam.');
      if (s.purpose === 'outro') warns.push(offGoalWarningHtml(g, s.amount));
    } else {
      // Uma ou duas formas de pagamento: cada uma entra com a sua parte, no seu cartão/conta e nas suas parcelas.
      var many = s.legs.length > 1, extraUse = {};
      s.limitInfos = [];
      s.legs.forEach(function(leg, li){
        var pre = many ? (li + 1) + 'ª forma (' + fmtMoney(leg.amount) + '): ' : '';
        if (leg.pay.indexOf('card:') === 0){
          var card = findById(State.cards, leg.pay.slice(5));
          var key0 = Cards.invoiceKeyFor(s.date, card), parts = splitInstallments(leg.amount, leg.n), first = Cards.invoiceDates(key0, card);
          parts.forEach(function(p, i){
            var due = Cards.invoiceDates(shiftMonthKey(key0, i), card).due.slice(0, 7), off = monthsFromNow(due);
            if (off >= 0 && off < s.hz) adds[off] = money((adds[off] || 0) + p);
          });
          notes.push(pre + 'Compra em ' + formatDateBr(s.date) + ': o ' + escapeHtml(card.name) + ' fecha dia ' + card.closingDay + ' e vence dia ' + card.dueDay + ', então a ' + (leg.n > 1 ? '1ª parcela' : 'compra') + ' entra na fatura de ' + Cards.invoiceLabel(key0, card) + ' (fecha ' + formatDateBr(first.closing) + ', vence ' + formatDateBr(first.due) + ').');
          if (leg.n > 1){
            var lastD = Cards.invoiceDates(shiftMonthKey(key0, leg.n - 1), card);
            notes.push(pre + leg.n + ' parcelas de cerca de ' + fmtMoney(parts[1] || parts[0]) + ', uma por fatura: da fatura de ' + Cards.invoiceLabel(key0, card) + ' (vence ' + formatDateBr(first.due) + ') até a de ' + Cards.invoiceLabel(shiftMonthKey(key0, leg.n - 1), card) + ' (vence ' + formatDateBr(lastD.due) + '). Cada parcela pesa no mês em que a fatura vence.');
          }
          var limit = Number(card.limit) || 0, used = money(cardUsed(card) + (extraUse[card.id] || 0));
          extraUse[card.id] = money((extraUse[card.id] || 0) + leg.amount);
          if (limit > 0){
            var after = money(used + leg.amount);
            // A compra inteira (todas as parcelas) já ocupa o limite; ele volta aos poucos, conforme as faturas são pagas.
            var info = {name: card.name, limit: limit, used: used, avail: money(limit - used), after: after, availAfter: money(limit - after), amount: leg.amount, n: leg.n,
              usedPct: Math.min(100, Math.round(100 * used / limit)), newPct: Math.max(0, Math.min(100 - Math.min(100, Math.round(100 * used / limit)), Math.round(100 * leg.amount / limit))),
              pct: Math.round(100 * after / limit), over: after > limit + 0.004, short: money(Math.max(0, after - limit)), per: leg.n > 1 ? money(leg.amount / leg.n) : leg.amount};
            s.limitInfos.push(info);
            if (info.over) warns.push('Passa do limite disponível do ' + escapeHtml(card.name) + ': faltam ' + fmtMoney(info.short) + ' de limite.');
          }
        } else {
          var off0 = Math.max(0, monthsFromNow(monthKeyOf(s.date)));
          if (off0 < s.hz) adds[off0] = money((adds[off0] || 0) + leg.amount);
          var accId = leg.pay.indexOf('acc:') === 0 ? leg.pay.slice(4) : null;
          notes.push(pre + 'Sai ' + (accId ? 'da conta ' + escapeHtml((findById(State.accounts, accId) || {}).name || '') : 'em dinheiro') + ' em ' + formatDateBr(s.date) + '.');
        }
      });
      s.limitInfo = s.limitInfos[0] || null;
    }
    // Planejamento da categoria: o que cai neste mês.
    var thisMonth = s.isGoal ? 0 : adds[0] || 0, lim = budgetLimit(cur.key, s.cat);
    if (lim > 0 && thisMonth > 0){
      var spent = money((expenseCategoryTotals(cur.key)[s.cat] || 0) + thisMonth);
      notes.push('Planejamento de ' + escapeHtml(catLabel(s.cat, 'expense')) + ': ficaria em ' + fmtMoney(spent) + ' de ' + fmtMoney(lim) + ' (' + Math.round(100 * spent / lim) + '%).');
      if (spent > lim) warns.push(escapeHtml(catLabel(s.cat, 'expense')) + ' passaria do limite do mês em ' + fmtMoney(money(spent - lim)) + '.');
    }
  } else if (s.kind === 'ganho'){
    // Ganho entra como "saída negativa": soma ao saldo dos meses em que cai.
    if (s.freq === 'monthly'){
      for (var g2 = s.start; g2 < s.hz; g2++) adds[g2] = money((adds[g2] || 0) - s.amount);
      notes.push('Ganho de ' + fmtMoney(s.amount) + ' todo mês: ' + fmtMoney(money(s.amount * 12)) + ' em um ano.');
    } else {
      if (s.start < s.hz) adds[s.start] = money((adds[s.start] || 0) - s.amount);
      notes.push('Entra uma vez só, ' + (s.start === 0 ? 'neste mês' : 'no mês que vem') + ', ' + (s.acc ? 'na conta ' + escapeHtml((findById(State.accounts, s.acc) || {}).name || '') : 'em dinheiro') + '.');
    }
  } else if (s.kind === 'emprestimo'){
    s.inflowNow = s.recv;
    for (var i = 1; i <= s.parcels && i < s.hz; i++) adds[i] = money((adds[i] || 0) + s.parcel);
    var total = money(s.parcel * s.parcels);
    notes.push(s.parcels + ' parcelas de ' + fmtMoney(s.parcel) + ' = ' + fmtMoney(total) + ' no total' + (s.recv > 0 ? '. Você recebe ' + fmtMoney(s.recv) + ' e paga ' + fmtMoney(money(total - s.recv)) + ' a mais (juros e taxas).' : '.'));
  } else {
    for (var j = s.start; j < s.hz; j++) adds[j] = money((adds[j] || 0) + s.monthly);
    notes.push('Gasto de ' + fmtMoney(s.monthly) + ' todo mês: ' + fmtMoney(money(s.monthly * 12)) + ' em um ano.');
    var limF = budgetLimit(cur.key, s.cat);
    if (limF > 0 && s.start === 0){
      var spF = money((expenseCategoryTotals(cur.key)[s.cat] || 0) + s.monthly);
      notes.push('Planejamento de ' + escapeHtml(catLabel(s.cat, 'expense')) + ' neste mês: ' + fmtMoney(spF) + ' de ' + fmtMoney(limF) + ' (' + Math.round(100 * spF / limF) + '%).');
      if (spF > limF) warns.push(escapeHtml(catLabel(s.cat, 'expense')) + ' passaria do limite do mês.');
    }
  }
  var cash = State.accounts.length ? totalAccountsBalance() : 0;
  var base = baselineMonths(s.hz, s.usesal);
  s.rows = projectCash(cash, base, adds, s.inflowNow, s.carry);
  s.rows.forEach(function(r, i){ r.parts = base[i].parts; r.incList = base[i].incList; });
  // Dois salários previstos somam nos ganhos: avisa para a pessoa conferir (o avulso costuma ser o salário antigo, de antes de usar “Meu salário”).
  var dups = duplicateSalaryForecasts(State.forecasts);
  if (dups.length) warns.push('Há dois salários previstos nos ganhos: “' + escapeHtml(dups[0].description || 'Salário') + '” de ' + fmtMoney(dups[0].amount) + ' (avulso) além do salário de “Meu salário”. Se for o mesmo, apague o avulso em Previstas: hoje os dois somam nos ganhos dos meses seguintes.');
  if (s.usesal && base.some(function(b){ return b.sal > 0; })) notes.push('Considerei o seu salário de cerca de ' + fmtMoney(salaryAverage()) + ' por mês (' + (salarySource() === 'calc' ? 'o líquido que você calculou na calculadora do salário' : 'média dos últimos meses') + ') nos meses em que ele ainda não está lançado nem previsto. Desmarque a opção acima para ver sem ele.');
  s.cash = cash;
  return s;
}

// Um mês no resultado: nome curto (“dez/26”) e marca de “agora” no mês atual.
function monthShort(r){ return monthLabelOf(r.key).split(' de ')[0].slice(0, 3) + '/' + r.key.slice(2, 4) + (/este mês/.test(r.label) ? ' · agora' : ''); }
function simCell(r){ return r.added > 0 ? '− ' + fmtMoney(r.added) : r.added < 0 ? '+ ' + fmtMoney(-r.added) : '—'; }
function simCls(r){ return r.added > 0 ? 'neg-text' : r.added < 0 ? 'pos-text' : ''; }
function sobra(v){ return '<span class="' + (v < 0 ? 'neg-text' : '') + '">' + fmtMoney(v) + '</span>'; }
// Tabela (telas largas) e cartões por mês (celular): o mesmo conteúdo, sem precisar rolar para os lados.
function monthsHtml(s){
  var table = '<div class="sim-table-wrap"><table class="data-table sim-table"><thead><tr><th>Mês</th><th title="Suas faturas que vencem no mês, contas fixas e parcelas de dívidas. No mês atual, só o que ainda está em aberto">Já assumido</th><th title="O que a simulação tira (ou põe) em cada mês: não entra no “Já assumido”">Simulação</th><th title="Ganhos previstos para o mês (salário e outras previsões)">Ganhos</th><th title="Ganhos − já assumido, sem a simulação">Sobra sem a simulação</th><th title="Ganhos − já assumido − simulação">Sobra com a simulação</th></tr></thead><tbody>' + s.rows.map(function(r){
    return '<tr><td>' + escapeHtml(monthShort(r)) + '</td><td class="tabular">' + fmtMoney(r.out) + '</td><td class="tabular ' + simCls(r) + '">' + simCell(r) + '</td><td class="tabular">' + fmtMoney(r.inc) + '</td>' +
      '<td class="tabular">' + sobra(r.base) + '</td><td class="tabular"><strong>' + sobra(r.sim) + '</strong></td></tr>'; }).join('') + '</tbody></table></div>';
  var cards = '<div class="sim-months">' + s.rows.map(function(r){
    return '<div class="sim-month"><div class="sm-head"><strong>' + escapeHtml(monthShort(r)) + '</strong><span>Sobra com a simulação <strong class="tabular">' + sobra(r.sim) + '</strong></span></div>' +
      '<div class="sm-grid"><span>Já assumido</span><b class="tabular">' + fmtMoney(r.out) + '</b><span>Simulação</span><b class="tabular ' + simCls(r) + '">' + simCell(r) + '</b>' +
      '<span>Ganhos</span><b class="tabular">' + fmtMoney(r.inc) + '</b><span>Sobra sem a simulação</span><b class="tabular">' + sobra(r.base) + '</b></div></div>'; }).join('') + '</div>';
  return chartHtml(s) + '<h4 class="st-day"><span>Mês a mês</span></h4>' + table + cards;
}
// Quanto sobra em cada mês, sem e com a simulação: duas linhas finas; a tabela logo abaixo traz os mesmos números.
function chartHtml(s){
  var box = document.getElementById('simResult'), W = Math.max(260, Math.min(720, (box ? box.clientWidth : 0) - 44 || 560)), H = 190, L = 46, R = 10, T = 12, B = 26, rows = s.rows, n = rows.length;
  var vals = rows.reduce(function(a, r){ return a.concat(r.base, r.sim); }, [0]), lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  var rough = (hi - lo || 1) / 3, pow = Math.pow(10, Math.floor(Math.log10(rough))), step = [1, 2, 2.5, 5, 10].map(function(m){ return m * pow; }).filter(function(v){ return v >= rough; })[0];
  lo = Math.floor(lo / step) * step; hi = Math.max(Math.ceil(hi / step) * step, lo + step);
  function x(i){ return L + (W - L - R) * (n > 1 ? i / (n - 1) : .5); }
  function y(v){ return T + (H - T - B) * (hi - v) / (hi - lo); }
  function line(k, cls){
    return '<path class="' + cls + '" d="' + rows.map(function(r, i){ return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(r[k]).toFixed(1); }).join('') + '"/>' +
      rows.map(function(r, i){ return '<circle class="' + cls + '" cx="' + x(i).toFixed(1) + '" cy="' + y(r[k]).toFixed(1) + '" r="3.5"/>'; }).join('');
  }
  var grid = '';
  for (var v = lo; v <= hi + step / 2; v += step) grid += '<line class="' + (Math.abs(v) < step / 2 ? 'zero' : 'grid') + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/><text class="money-tick" x="' + (L - 7) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + compactMoney(v) + '</text>';
  var every = Math.ceil(n * 44 / (W - L)), w = (W - L - R) / Math.max(1, n - 1);
  return '<figure class="sim-chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Quanto sobra em cada mês, sem e com a simulação. Os valores estão na tabela abaixo.">' + grid +
    rows.map(function(r, i){ return i % every ? '' : '<text x="' + x(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle') + '">' + monthLabelOf(r.key).slice(0, 3) + '</text>'; }).join('') +
    line('base', 'base') + line('sim', 'sim') +
    rows.map(function(r, i){ return '<rect class="sim-hit" x="' + (x(i) - w / 2).toFixed(1) + '" y="0" width="' + w.toFixed(1) + '" height="' + H + '" data-tip="' + escapeHtml(monthShort(r) + '||Sem a simulação: ' + fmtMoney(r.base) + '||Com a simulação: ' + fmtMoney(r.sim)) + '"/>'; }).join('') +
    '</svg><figcaption class="keys"><span><i class="base"></i>Sobra sem a simulação</span><span><i class="sim"></i>Sobra com a simulação</span></figcaption></figure>';
}
// De onde vem cada número do “Já assumido” e dos “Ganhos”, mês a mês.
function detailHtml(s, how){
  function list(r){ return r.incList && r.incList.length ? r.incList.map(function(x){ return escapeHtml(x.name) + ' ' + fmtMoney(x.amount); }).join(' + ') : '—'; }
  return '<details class="sim-detail"><summary>De onde vem cada número</summary><div class="sim-table-wrap"><table class="data-table sim-detail-table"><thead><tr><th>Mês</th><th>Faturas (sua parte)</th><th>Contas fixas</th><th>Dívidas</th><th>Ganhos previstos</th></tr></thead><tbody>' +
    s.rows.map(function(r){
      var p = r.parts || {};
      return '<tr><td>' + escapeHtml(monthShort(r)) + '</td><td class="tabular">' + fmtMoney(p.invoices || 0) + (p.now ? ' <small>(o que falta pagar)</small>' : '') + '</td><td class="tabular">' + fmtMoney(p.bills || 0) + '</td><td class="tabular">' + fmtMoney(p.debts || 0) + '</td><td>' + list(r) + '</td></tr>';
    }).join('') + '</tbody></table></div>' +
    '<p class="tx-meta">' + how + '</p><p class="tx-meta">Faturas: só a sua parte das que vencem no mês. Este mês (primeira linha) traz só o que ainda está em aberto: faturas a pagar, contas fixas pendentes (inclusive atrasadas), gastos agendados e a parcela da dívida que ainda não foi paga. Contas fixas no cartão contam no mês em que a fatura vence. Dívidas: a parcela mensal, até terminar de pagar. Ganhos: as previsões do mês e, se marcado, o salário de costume nos meses sem salário previsto.</p></details>';
}
// Cartão: limite do cartão antes e depois da compra, com barra (o que já usa + esta compra).
function limitHtml(s){
  var list = s.limitInfos || (s.limitInfo ? [s.limitInfo] : []);
  return list.map(function(L){
    var tone = L.over ? 'bad' : L.pct >= 90 ? 'warn' : 'good';
    return '<div class="sim-limit ' + tone + '"><div class="sl-head"><strong>Limite do cartão · ' + escapeHtml(L.name) + '</strong>' +
      '<span>' + (L.over ? 'não cabe: faltam ' + fmtMoney(L.short) : 'depois da compra, sobram ' + fmtMoney(L.availAfter) + ' de ' + fmtMoney(L.limit)) + '</span></div>' +
      '<div class="sl-bar" role="img" aria-label="' + L.pct + '% do limite usado depois da compra"><span class="used" style="width:' + L.usedPct + '%"></span><span class="new" style="width:' + L.newPct + '%"></span></div>' +
      '<details class="sim-more"><summary>Ver o limite antes e depois</summary><div class="sl-grid"><span>Limite</span><b class="tabular">' + fmtMoney(L.limit) + '</b><span>Já usado</span><b class="tabular">' + fmtMoney(L.used) + '</b>' +
        '<span>Disponível agora</span><b class="tabular">' + fmtMoney(L.avail) + '</b><span>' + ((s.legs || []).length > 1 ? 'Esta parte da compra' : 'Esta compra') + (L.per !== undefined && L.n > 1 ? ' (' + L.n + 'x de ' + fmtMoney(L.per) + ')' : '') + '</span><b class="tabular">' + fmtMoney(L.amount) + '</b>' +
        '<span>Disponível depois</span><b class="tabular ' + (L.over ? 'neg-text' : '') + '">' + fmtMoney(L.availAfter) + '</b></div>' +
      '<p class="tx-meta">A compra toda (todas as parcelas) ocupa o limite agora, e ele volta a ser liberado conforme você paga cada fatura.</p></details></div>';
  }).join('');
}
// A resposta em duas partes: uma frase curta e grande, e a explicação (em texto corrido, ela continua a frase).
function verdictOf(s){
  var red = firstRedMonth(s.rows), first = s.rows[0], min = Math.min.apply(null, s.rows.map(function(r){ return r.sim; }));
  var gain = s.rows.filter(function(r){ return r.added < 0; })[0], over = (s.limitInfos || []).filter(function(i){ return i.over; })[0];
  function name(r){ return r.label.replace(' (este mês)', ''); }
  if (s.kind === 'ganho' && gain) return ['good', 'Com esse ganho, sobra mais', name(gain) + ' ficaria com ' + fmtMoney(gain.sim) + ' (' + fmtMoney(-gain.added) + ' a mais)' + (s.freq === 'monthly' ? ', e o mesmo vale para os meses seguintes.' : '.')];
  if (s.isGoal && s.goalShort > 0) return ['bad', 'Não cabe na meta', 'faltam ' + fmtMoney(s.goalShort) + ' no que você guardou.'];
  if (s.isGoal) return s.purpose === 'outro' ? ['warn', 'Encolhe a sua meta', 'usa dinheiro guardado para outra coisa. As contas do banco não mudam.'] : ['good', 'Cabe na meta', 'o dinheiro sai dela, para o objetivo dela. As contas do banco não mudam.'];
  if (over) return ['bad', 'Não cabe no limite do cartão', 'faltam ' + fmtMoney(over.short) + ' de limite disponível' + (s.limitInfos.length > 1 ? ' no ' + escapeHtml(over.name) : '') + '.'];
  if (red) return ['bad', 'Não cabe nas contas', 'deixa ' + name(red) + ' no vermelho (' + fmtMoney(red.sim) + ')' + (red.wasRed ? ', mês que já estava negativo sem a simulação.' : '.')];
  if (s.cash > 0 && first.sim < s.cash * 0.1) return ['warn', 'Aperta as contas', 'cabe, mas neste mês sobrariam só ' + fmtMoney(first.sim) + '.'];
  return ['good', 'Cabe nas contas', 'o menor valor que sobra num mês seria ' + fmtMoney(min) + '.'];
}
function resultHtml(s){
  if (s.error) return '<div class="empty-state">' + icon('calc') + '<p>' + escapeHtml(s.error.replace(/^Informe o valor da compra\.$/, 'Preencha o valor para ver como ficariam as contas.')) + '</p></div>';
  var verdict = verdictOf(s);
  var noAcc = !State.accounts.length ? '<p class="tx-meta">Sem contas cadastradas, o primeiro mês parte de R$ 0,00. Cadastre suas contas em “Contas e cartões” para um resultado mais real.</p>' : '';
  var how = (s.carry ? 'O saldo parte do que há nas contas hoje (' + fmtMoney(s.cash) + ') e o que sobra (ou falta) de um mês segue para o outro.' :
    'Cada mês é visto sozinho: ganhos − o que já está assumido = “sobra sem a simulação”; tirando a simulação, “sobra com a simulação”. A simulação não entra no “Já assumido”: ela aparece só na sua coluna e desconta na última. Só o mês atual parte do que há nas contas hoje (' + fmtMoney(s.cash) + '). Marque “Somar o que sobra…” para acumular de um mês para o outro.') +
    ' Já assumido = faturas suas que vencem no mês, contas fixas e parcelas de dívidas; no mês atual, só o que ainda está em aberto.';
  return '<div class="sim-verdict ' + verdict[0] + '">' + icon({good: 'done', warn: 'alert', bad: 'x'}[verdict[0]]) + '<div><strong>' + verdict[1] + '<span class="sr-only">:</span></strong> <p>' + verdict[2] + '</p></div></div>' +
    (s.warns.length ? '<ul class="sim-warns">' + s.warns.map(function(w){ return '<li>' + w + '</li>'; }).join('') + '</ul>' : '') +
    (verdict[1].indexOf('limite') > 0 ? limitHtml(s) + monthsHtml(s) : (s.isGoal ? '' : monthsHtml(s)) + limitHtml(s)) +
    '<ul class="sim-notes">' + s.notes.map(function(n){ return '<li>' + n + '</li>'; }).join('') + '</ul>' + noAcc + (s.isGoal ? '' : detailHtml(s, how));
}

// Painel da guia “Simular” (no Extrato): formulário à esquerda e resultado ao lado, ao vivo.
// Montado de novo toda vez que a guia abre, para refletir as contas, cartões e metas de agora.
export function renderSimulator(){
  var panel = document.getElementById('simPanel');
  if (!panel) return;
  panel.innerHTML = formHtml('<div class="sim-actions"><button type="submit" class="btn btn-primary" id="simSubmit">Registrar de verdade</button>' +
    '<button type="button" class="btn btn-ghost" id="simClear">Limpar</button>' +
    '<p class="form-error" id="simError" role="alert"></p></div>');
  ['simPay', 'simPay2', 'simFixPay'].forEach(function(id){ payPicker(document.getElementById(id)); });
  syncSimulator();
}
function syncSimulator(e){
  var form = document.getElementById('simForm'), panel = document.getElementById('simPanel');
  if (!form || !panel) return;
  var id = e && e.target ? e.target.id : '';
  if (id === 'simAmount' || id === 'simAmount1' || id === 'simAmount2') fillSplitPair(panel, {total: 'simAmount', a1: 'simAmount1', a2: 'simAmount2'}, id);
  qs('#simPay2Hint', panel).textContent = splitHint(money(qs('#simAmount', panel).value), money(qs('#simAmount1', panel).value), money(qs('#simAmount2', panel).value));
  var kind = (qs('input[name=kind]:checked', panel) || {}).value;
  qsa('[data-for]', panel).forEach(function(el){ el.hidden = el.getAttribute('data-for').split(',').indexOf(kind) < 0; });
  var pay = qs('#simPay', panel).value;
  qs('[data-card]', panel).hidden = !(kind === 'compra' && pay.indexOf('card:') === 0);
  var c2 = qs('[data-card2]', panel); if (c2) c2.hidden = !(kind === 'compra' && (qs('#simPay2', panel).value || '').indexOf('card:') === 0);
  qs('[data-goalbox]', panel).hidden = !(kind === 'compra' && pay.indexOf('goal:') === 0);
  var s = readForm(form);
  // Redesenha a cada tecla: o que a pessoa abriu continua aberto.
  var out = qs('#simResult', panel), open = qsa('details', out).map(function(d){ return d.open ? d.className : ''; });
  out.innerHTML = resultHtml(compute(s) || s);
  qsa('details', out).forEach(function(d){ if (open.indexOf(d.className) >= 0) d.open = true; });
  wireTooltips(out, '.sim-hit');
  var err = document.getElementById('simError'); if (err) err.textContent = '';
}
async function submitSimulator(e){
  e.preventDefault();
  var form = document.getElementById('simForm'), err = document.getElementById('simError');
  var s = readForm(form);
  if (s.error){ err.textContent = s.error; return; }
  if (s.kind === 'compra' && s.isGoal){
    s.goal = findById(State.goals, s.pay.slice(5));
    if (s.amount > Number(s.goal.currentAmount || 0) + 0.001){ err.textContent = 'A meta só tem ' + fmtMoney(s.goal.currentAmount || 0) + ' guardados.'; return; }
  }
  await registerSimulation(s);
  renderSimulator();   // começa uma simulação nova
}

// Registrar de verdade: o que foi simulado vira lançamento, dívida ou conta fixa.
export async function registerSimulation(s){
  if (s.kind === 'compra'){
    var tx = {type: 'expense', amount: s.amount, category: s.cat, categoryLabel: catLabel(s.cat, 'expense'), date: s.date, description: s.name, paymentMethod: null, accountId: null, createdAt: Date.now()};
    var g = s.isGoal ? findById(State.goals, s.pay.slice(5)) : null;
    if (g){
      // Direto na meta, ou também como gasto no Extrato (sem mexer no saldo de nenhuma conta).
      var txId = null;
      if (s.gmode === 'lancar'){
        tx.paymentMethod = 'conta'; tx.goalId = g.id; tx.description = (s.name || catLabel(s.cat, 'expense')) + ' (da meta ' + g.name + ')';
        var saved = await saveTransactions([tx]);
        txId = saved[0].id;
      }
      await goalMove(g.id, 'withdraw', s.amount, Object.assign({purpose: s.purpose === 'outro' ? 'outro' : 'meta'}, txId ? {txId: txId} : {}));
      renderAll();
      toast(fmtMoney(s.amount) + ' saíram de “' + g.name + '”' + (txId ? ' e entraram no Extrato' : '') + (s.purpose === 'outro' ? '. É para outra coisa: lembre de repor.' : '.'));
      return;
    }
    // Uma ou duas formas de pagamento: cada uma vira o seu lançamento (parcelado, se for cartão), todos do mesmo grupo.
    var toSave = [], where = [];
    s.legs.forEach(function(leg){
      var t = Object.assign({}, tx, {amount: leg.amount});
      applyPayment(t, leg.pay);
      var ln = t.paymentMethod === 'cartao' ? leg.n : 1;
      t.amount = Tx.purchaseTotal(leg.amount, ln, null);
      toSave = toSave.concat(expandInstallments(t, ln, 1));
      var cardT = t.paymentMethod === 'cartao' ? findById(State.cards, t.cardId) : null;
      where.push(cardT ? 'fatura de ' + Cards.invoiceLabel(Cards.invoiceKeyFor(s.date, cardT), cardT) + ' do ' + cardT.name + (ln > 1 ? ' em ' + ln + 'x' : '') : 'descontada da conta');
    });
    await saveTransactions(toSave);
    renderAll();
    toast('Compra registrada' + (where.length > 1 ? ' em duas formas: ' + where.join(' + ') : where[0] === 'descontada da conta' ? ' e descontada da conta' : ' na ' + where[0]) + '.');
    return;
  }
  if (s.kind === 'ganho'){
    var incCat = (incomeCats().filter(function(c){ return c.id === 'salario'; })[0] || incomeCats()[0] || {id: 'outros_receita'}).id;
    if (s.freq === 'monthly'){
      // Todo mês: vira uma previsão recorrente (aparece em “Previstas” e entra na previsão do mês).
      var sd = s.start === 0 ? todayKey() : shiftMonthKey(monthBounds(0).key, 1) + '-01';
      var fc = {description: s.name, amount: s.amount, date: sd, recurring: true, category: /sal[aá]rio/i.test(s.name) ? 'salario' : 'outros_receita', received: {}, createdAt: Date.now()};
      var savedF = await Store.add(k(), 'forecasts', fc);
      State.forecasts.push(savedF);
      renderAll();
      toast('Ganho previsto de ' + fmtMoney(s.amount) + ' por mês adicionado em “Previstas”. Quando cair, é só registrar o recebimento.');
      return;
    }
    var itx = {type: 'income', amount: s.amount, category: incCat, categoryLabel: catLabel(incCat, 'income'), date: s.start === 0 ? todayKey() : shiftMonthKey(monthBounds(0).key, 1) + '-01',
      description: s.name, paymentMethod: null, accountId: s.acc || null, createdAt: Date.now()};
    await saveTransactions([itx]);
    renderAll();
    toast('Ganho de ' + fmtMoney(s.amount) + ' registrado' + (s.start === 0 ? '.' : ' para o mês que vem.'));
    return;
  }
  if (s.kind === 'emprestimo'){
    var debt = {name: s.name, kind: 'emprestimo', creditor: '', totalAmount: money(s.parcel * s.parcels), paidAmount: 0, monthlyPayment: s.parcel, urgency: 'media', createdAt: Date.now()};
    var savedD = await Store.add(k(), 'debts', debt);
    State.debts.push(savedD);
    renderAll();
    toast('Dívida “' + s.name + '” registrada em Compromissos.' + (s.recv > 0 ? ' O dinheiro que entrou (' + fmtMoney(s.recv) + ') não foi lançado: registre como ganho ou transferência se já caiu na conta.' : ''));
    showTab('dividas');
    return;
  }
  var start = shiftMonthKey(monthBounds(0).key, s.start);
  var bill = {name: s.name, category: s.cat, amount: s.monthly, every: 1, dueDay: s.day, startMonth: start, pay: s.pay, amounts: [], paid: {}, createdAt: Date.now()};
  var savedB = await Store.add(k(), 'bills', bill);
  State.bills.push(savedB);
  renderAll();
  toast('Conta fixa “' + s.name + '” adicionada no Extrato, a partir de ' + monthLabelOf(start) + '.');
}

export function wireSimulator(){
  var form = document.getElementById('simForm');
  if (form){
    form.addEventListener('input', syncSimulator); form.addEventListener('change', syncSimulator);
    form.addEventListener('submit', submitSimulator);
    form.addEventListener('click', function(e){ if (e.target.closest('#simClear')) renderSimulator(); });
  }
}
