/*
 * Compromissos: dívidas (Eu devo) e valores a receber (Me devem).
 * Parte da interface separada do app.js (veja o comentário no topo do app.js).
 */
import {debtLeft, debtInstallments, debtPay} from '../domain/debts.js';
import {purchaseDateOf} from '../domain/transactions.js';
import {pixKeyProblem, whatsappNumber} from '../domain/contact.js';
import * as Cards from '../domain/cards.js';
import {todayKey, parseDate, monthKeyOf, formatDateBr, formatDateFull, validDateStr, monthLabelOf, shiftMonthKey, monthBounds} from '../domain/dates.js';
import {money, sumMoney, fmtMoney} from '../domain/money.js';
import {findById, uid} from '../domain/util.js';
import {clampInstall} from '../domain/transactions.js';

import {invoiceKeyFor, invoiceDates} from '../domain/cards.js';
import {recvInstallInfo, recvNextAmount, recvNextDue, recvRemaining, recvDefaultRefund, recvDueByMonth, recvDueCount, recvParts} from '../domain/receivables.js';

import {DEFAULT_URGENCY, urgencyOf, byUrgency} from '../domain/urgency.js';
import {Store} from '../data/store.js';

import {getPrefs, setPref} from '../data/session.js';
import {qs, qsa, escapeHtml, optionsHtml, labelOf, icon, toast, toastAction, autoFocus} from './dom.js';
import {openModal, confirmAction} from './modal.js';
import {DEBT_KINDS, RECV_KINDS} from './constants.js';
import {paymentLabel, renderDashboard, upcomingCommitments} from './home-tab.js';
import {calm, countMoney, isFresh, markFresh, showDone} from './motion.js';
import {renderAll} from './shell.js';
import {State, URGENCY_RANK, accountName, catLabel, expandInstallments, installHint, installmentGroups, k, setUrgency, sortTransactions, urgencyOptions, urgencySelectHtml} from './state.js';
import {saveTransactions} from './tx-edit.js';
import {chargeLink, importChargeFile, sharePayloadFor, shareReceivable} from './share-charge.js';
import {notifyDebtPayment, notifyDebtUndo, notifyReceipt, pendingPaidEvents, saveSharedRow, sharedRowOf} from './shared-sync.js';
import {accountSelectHtml, fold, installStepperHtml} from './tx-list.js';
import {showChargePdf} from './charge-pdf.js';

/* ---------- Dívidas ---------- */
// Nomes já usados em Compromissos (quem te deve e a quem você deve), para sugerir ao digitar.
export function renderPeopleList(){
  var people = {};
  State.receivables.forEach(function(r){ var n = String(r.person || '').trim(); if (n) people[fold(n)] = n; });
  State.debts.forEach(function(d){ var n = String(d.creditor || '').trim(); if (n && !people[fold(n)]) people[fold(n)] = n; });
  document.getElementById('peopleList').innerHTML = Object.keys(people).sort().map(function(key){ return '<option value="' + escapeHtml(people[key]) + '">'; }).join('');
}
// Botão "Mais" com as ações menos usadas (editar, excluir...), para os cartões não ficarem lotados.
export function moreMenu(items){
  return '<details class="card-menu"><summary class="btn btn-ghost btn-sm" title="Mais ações">' + icon('more') + '<span class="sr-only">Mais ações</span></summary>' +
    '<div class="more-pop">' + items.join('') + '</div></details>';
}
// Cabeçalho do grupo de uma pessoa: inicial, nome, resumo e quanto falta (label diz quem deve a quem; key identifica o total que conta).
function personHead(name, meta, label, total, key, extra){
  return '<div class="person-head"><span class="avatar" aria-hidden="true">' + escapeHtml((name[0] || '?').toUpperCase()) + '</span>' +
    '<div class="person-info"><h4>' + escapeHtml(name || 'Sem nome de quem cobra') + '</h4><span class="tx-meta">' + meta + '</span></div>' +
    '<div class="person-total"><span class="tx-meta">' + label + '</span> <strong class="tabular" data-person-sum="' + escapeHtml(key) + '">' + fmtMoney(total) + '</strong></div>' +
    (extra ? '<div class="person-acts">' + extra + '</div>' : '') + '</div>';
}
function countPeople(grid, sums){
  qsa('[data-person-sum]', grid).forEach(function(el){ var key = el.getAttribute('data-person-sum'); if (key in sums) countMoney(el, 'pessoa-' + key, sums[key]); });
}
function plural(n, one, many){ return n + ' ' + (n === 1 ? one : many); }
// Quando vence, em palavras: “vence hoje (17/11)”, “vence em 11 dias (28/11)”, “atrasado desde 05/11”.
function dueInfo(due){
  if (!due) return {text: 'sem data combinada', cls: ''};
  var today = todayKey(), days = Math.round((parseDate(due) - parseDate(today)) / 86400000);
  var day = due.slice(0, 4) === today.slice(0, 4) ? formatDateBr(due) : formatDateFull(due);
  if (days < 0) return {text: 'atrasado desde ' + day, cls: 'neg-text', late: true};
  if (days < 2) return {text: (days ? 'vence amanhã' : 'vence hoje') + ' (' + day + ')', cls: 'soon-text'};
  return {text: days <= 15 ? 'vence em ' + days + ' dias (' + day + ')' : 'vence em ' + day, cls: days <= 3 ? 'soon-text' : ''};
}
function upFirst(t){ return t.charAt(0).toUpperCase() + t.slice(1); }

// No alto: quanto você deve e quanto te devem (nos próprios botões de alternar) e o que vence primeiro de cada lado.
function renderCommitTop(){
  countMoney(document.getElementById('commitOwe'), 'commit-owe', sumMoney(State.debts, debtLeft));
  countMoney(document.getElementById('commitOwed'), 'commit-owed', sumMoney(State.receivables, recvRemaining));
  function byDate(a, b){ return a.date.localeCompare(b.date); }
  var pay = upcomingCommitments().filter(function(c){ return c.date; }).sort(byDate)[0];
  var get = State.receivables.filter(function(r){ return recvRemaining(r) > 0 && recvNextDue(r); })
    .map(function(r){ return {title: r.person + (r.description ? ' · ' + r.description : ''), date: recvNextDue(r), amount: recvInstallInfo(r) ? recvNextAmount(r) : recvRemaining(r), go: 'receber'}; }).sort(byDate)[0];
  function row(c, lbl){
    var due = dueInfo(c.date);
    return '<button type="button" class="cn-row" data-go="' + c.go + '"><span class="cn-what"><strong>' + escapeHtml(c.title) + '</strong><small>' + lbl + ', <span class="' + due.cls + '">' + due.text + '</span></small></span><span class="cn-amt tabular">' + fmtMoney(c.amount) + '</span></button>';
  }
  document.getElementById('commitNext').innerHTML = '<h3>Vence primeiro</h3>' + (pay ? row(pay, 'A pagar') : '') + (get ? row(get, 'A receber') : '') +
    (pay || get ? '' : '<p class="tx-meta">Nada com data marcada.</p>');
}
// Registrou: o botão da linha vira um “feito” e, se nada mais falta, a linha se fecha antes de a lista ser redesenhada.
async function rowDone(sel, gone){
  var btn = qs(sel);
  if (calm() || !btn || !btn.offsetParent) return;
  await showDone(btn);
  var row = gone && btn.closest('.debt-card');
  if (!row || !row.animate) return;
  row.style.overflow = 'hidden';
  await row.animate([{height: row.offsetHeight + 'px', opacity: 1}, {height: 0, paddingTop: 0, paddingBottom: 0, opacity: 0}], {duration: 260, easing: 'ease-in', fill: 'forwards'}).finished.catch(function(){});
}
export function renderDebts(){
  renderPeopleList();
  renderCommitTop();
  var gs = installmentGroups().filter(function(g){ return g.future.length; });
  // As compras parceladas no cartão ficam só em "Contas e cartões" (não aparecem duas vezes).
  document.getElementById('installDebtWrap').innerHTML = gs.length ?
    '<div class="tip-box install-note">' + icon('card') + '<span><strong>' + plural(gs.length, 'compra parcelada', 'compras parceladas') + ' no cartão</strong> (faltam ' + fmtMoney(sumMoney(gs, function(g){ return g.remaining; })) + ') ficam em “Contas e cartões” e entram sozinhas na fatura. Cadastre aqui só o que foi comprado no cartão de outra pessoa.</span>' +
    '<button class="btn btn-ghost btn-sm" type="button" data-goto="cartoes">Ver nos cartões</button></div>' : '';
  var grid = document.getElementById('debtGrid');
  if (!State.debts.length){ grid.innerHTML = '<p class="empty-state card">' + icon('check') + 'Nenhuma dívida cadastrada. Se você não tem dívidas, ótimo: pode pular esta parte.</p>'; return; }
  // Quitadas por último; entre as abertas, a mais urgente e depois a maior.
  var debts = byUrgency(State.debts, function(a, b){ return debtLeft(b) - debtLeft(a); });
  debts.sort(function(a, b){ return (debtLeft(a) <= 0) - (debtLeft(b) <= 0); });
  // Agrupadas por quem cobra (sem diferenciar maiúscula e acento). Sem nenhum nome, a lista fica simples.
  var groups = {}, order = [];
  debts.forEach(function(d){
    var name = String(d.creditor || '').trim(), key = name ? fold(name) : '';
    if (!groups[key]){ groups[key] = {name: name, list: []}; order.push(key); }
    groups[key].list.push(d);
  });
  if (order.length === 1 && order[0] === ''){ grid.innerHTML = '<section class="person-group card" aria-label="Suas dívidas"><div class="debt-grid person-items">' + listWithDone(debts, function(d){ return debtLeft(d) <= 0; }, debtCardHtml, 'Dívidas pagas', 'debt:', grid) + '</div></section>'; return; }
  order.sort(function(a, b){ return (a === '') - (b === ''); });
  var sums = {};
  grid.innerHTML = order.map(function(key){
    var g = groups[key], open = g.list.filter(function(d){ return debtLeft(d) > 0; }), left = sumMoney(open, debtLeft), who = escapeHtml(g.name);
    var meta = (g.list.length > 1 || !open.length ? plural(g.list.length, 'dívida', 'dívidas') + ' · ' : '') + (open.length ? open.length + ' em aberto' : 'tudo pago');
    sums['d:' + key] = open.length ? left : sumMoney(g.list, function(d){ return d.totalAmount; });
    return '<section class="person-group card' + (open.length ? '' : ' all-done') + '" aria-label="' + (key ? 'Você deve a ' + who : 'Dívidas sem nome de quem cobra') + '">' +
      personHead(g.name, key ? meta : meta + ' · em ⋯, Editar, diga a quem você deve', open.length ? 'Você deve' + (key ? '<span class="sr-only"> a ' + who + '</span>' : '') : 'Tudo pago', sums['d:' + key], 'd:' + key) +
      '<div class="debt-grid person-items">' + listWithDone(g.list, function(d){ return debtLeft(d) <= 0; }, debtCardHtml, 'Dívidas pagas', 'debt:' + key, grid) + '</div></section>';
  }).join('');
  countPeople(grid, sums);
}
// Itens já pagos/recebidos ficam recolhidos num bloco “Pagas”/“Recebidos”; a pessoa abre se quiser (a escolha
// vale até recarregar). Os em aberto vêm primeiro.
function listWithDone(list, isDone, cardFn, label, stateKey, grid){
  State.doneOpen = State.doneOpen || {};
  if (grid && !grid._doneWired){
    grid._doneWired = true;
    grid.addEventListener('toggle', function(e){ var d = e.target; if (d.matches && d.matches('[data-done-key]')) State.doneOpen[d.getAttribute('data-done-key')] = d.open; }, true);
  }
  var open = list.filter(function(x){ return !isDone(x); }), done = list.filter(isDone);
  return open.map(function(x){ return cardFn(x, open.length === 1); }).join('') + (done.length ? '<details class="done-items" data-done-key="' + escapeHtml(stateKey) + '"' + (State.doneOpen[stateKey] ? ' open' : '') + '><summary>' +
    icon('chevron-right') + label + ' (' + done.length + ')</summary><div class="debt-grid">' + done.map(function(x){ return cardFn(x, false); }).join('') + '</div></details>' : '');
}
// No celular cada compromisso é uma linha compacta (nome, o que vem e quanto falta) que abre o cartão completo ao tocar. No computador a linha
// não aparece e os botões ficam à vista. O que a pessoa abriu fica aberto ao atualizar; o que pede atenção (aviso da outra pessoa, parcelas para
// atualizar) e o único valor em aberto de alguém já vêm abertos. kind: 'd' (dívida) ou 'r' (a receber).
function compactCard(kind, id, o){
  State.dcOpen = State.dcOpen || {};
  var key = kind + id, open = State.dcOpen[key] === undefined ? !!(o.attention || o.only) : !!State.dcOpen[key];
  return {cls: (open ? ' dc-open' : '') + (o.late ? ' dc-late' : '') + (isFresh(id) ? ' is-fresh' : ''), sum:
    '<button type="button" class="dc-sum" data-dc-toggle="' + escapeHtml(key) + '" aria-expanded="' + open + '">' +
      '<span class="dc-main"><strong>' + escapeHtml(o.name) + '</strong><small' + (o.late ? ' class="neg-text"' : '') + '>' + escapeHtml(o.detail) + (o.attention ? ' · precisa de atenção' : '') + '</small></span>' +
      '<span class="dc-amt tabular">' + fmtMoney(o.amount) + '</span>' + icon('chevron-right') +
      (o.pct > 0 && o.pct < 1 ? '<span class="dc-bar" aria-hidden="true"><span style="width:' + Math.round(o.pct * 100) + '%"></span></span>' : '') + '</button>'};
}
// O que já foi pago de um valor: a barra só aparece quando há algo pago e ainda falta.
function paidBarHtml(paid, total, pct, done, label){
  return done || !(Number(paid) > 0) ? '' : '<div class="paid-bar"><div class="progress"><span style="width:' + (pct * 100) + '%"></span></div><span class="debt-figs tabular">' + label + ' ' + fmtMoney(paid) + ' de ' + fmtMoney(total) + '</span></div>';
}
function debtCardHtml(d, only){
  var remaining = debtLeft(d);
  var pct = d.totalAmount > 0 ? Math.min(1, Number(d.paidAmount||0)/Number(d.totalAmount)) : 0;
  var done = remaining <= 0;
  var inst = debtInstallments(d), per = inst ? inst.per : 0, total = inst ? inst.total : 0, left = inst ? inst.left : 0;
  var dpend = d.shared && d.shared.sid ? pendingPaidEvents(sharedRowOf(d.shared.sid)) : [];
  var cc = compactCard('d', d.id, {name: d.name, amount: remaining, pct: pct, attention: dpend.length > 0, only: only, late: false,
    detail: done ? 'Quitada' : per ? 'Parcela ' + fmtMoney(per) + ' · faltam cerca de ' + left + ' de ' + total : 'Falta pagar'});
  return '<div class="debt-card' + cc.cls + '">' + cc.sum +
    '<div class="budget-top"><h4>' + escapeHtml(d.name) + '</h4><span class="card-tags"><span class="pill">' + escapeHtml(labelOf(DEBT_KINDS, d.kind) || 'Dívida') + '</span>' +
      (done ? '' : urgencySelectHtml('debts', d, d.name)) + '</span></div>' +
    '<div class="dc-amount"><strong class="tabular">' + fmtMoney(done ? d.totalAmount : remaining) + '</strong></div>' +
    '<div class="card-actions">' +
      (done ? '<span class="status-pill good">' + icon('check') + 'Quitada</span>' : '<button class="btn btn-primary btn-sm" type="button" data-debt-pay="' + d.id + '" title="Registrar pagamento">Paguei<span class="sr-only">: registrar pagamento de ' + escapeHtml(d.name) + '</span></button>') +
      moreMenu(['<button type="button" data-debt-edit="' + d.id + '">' + icon('edit') + 'Editar nome e a quem devo</button>',
        '<button type="button" class="danger" data-debt-del="' + d.id + '">' + icon('trash') + 'Excluir</button>']) +
    '</div>' +
    '<div class="dc-rest">' +
      (per ? '<span class="tx-meta">' + fmtMoney(per) + ' por mês' + (remaining > 0 ? ' · faltam cerca de ' + left + ' de ' + total + ' parcelas' : '') + '</span>' : '') +
      paidBarHtml(d.paidAmount, d.totalAmount, pct, done, 'Pago') +
      (d.shared ? '<span class="tx-meta">Cobrança enviada por ' + escapeHtml(d.shared.from) + ' em ' + formatDateBr(d.shared.at) + '</span>' : '') +
      (d.shared && d.shared.pix && !done ? '<span class="tx-meta pix-line">Chave Pix: <strong>' + escapeHtml(d.shared.pix) + '</strong> <button class="btn btn-ghost btn-sm" type="button" data-copy-pix="' + escapeHtml(d.shared.pix) + '">' + icon('copy') + 'Copiar</button></span>' : '') +
      sharedDebtHtml(d) +
      paymentLogHtml(d.payments, 'debt', d.id, d.creditor) +
    '</div></div>';
}

// Cobrança compartilhada (shared-sync.js): com quem acompanha e avisos esperando decisão.
function sharedRecvHtml(r){
  if (!r.sharedId) return '';
  var pend = pendingPaidEvents(sharedRowOf(r.sharedId)), who = escapeHtml(String(r.person).split(' ')[0]);
  return '<div class="shared-line">' + (r.sharedWith ? '<span class="status-pill good">Acompanhando com ' + who + '</span>' : '<span class="status-pill">Link enviado · esperando ' + who + ' aceitar</span>') + '</div>' +
    (pend.length ? '<div class="sync-alert" role="status">' + icon('chat') + '<span>' + who + ' avisou que pagou <strong class="tabular">' + fmtMoney(sumMoney(pend, function(e){ return e.amount; })) + '</strong>' +
      (pend.length > 1 ? ' (' + pend.length + ' avisos)' : ' em ' + formatDateBr(pend[0].date || todayKey())) + '. Confira e confirme.</span>' +
      '<button class="btn btn-primary btn-sm" type="button" data-shared-pending="' + r.id + '">Ver e confirmar</button></div>' : '');
}
function sharedDebtHtml(d){
  if (!(d.shared && d.shared.sid)) return '';
  var pend = pendingPaidEvents(sharedRowOf(d.shared.sid)), who = escapeHtml(String(d.shared.from || '').split(' ')[0]);
  return '<div class="shared-line"><span class="status-pill good">Acompanhando com ' + who + '</span>' +
    (pend.length ? '<span class="tx-meta">' + fmtMoney(sumMoney(pend, function(e){ return e.amount; })) + ' esperando ' + who + ' confirmar</span>' : '') + '</div>';
}

// Registrar pagamento de dívida: quantas parcelas, de qual conta saiu e se conta como gasto do mês.
// Cada pagamento fica no histórico da dívida e pode ser desfeito (o registro continua, marcado).
export async function payDebt(id){
  var d = findById(State.debts, id);
  var remaining = debtLeft(d), inst = debtInstallments(d);
  var per = inst ? inst.per : 0, maxN = inst ? Math.max(1, inst.left) : 1;
  var a = await openModal({
    title: 'Registrar pagamento',
    body: '<p>“' + escapeHtml(d.name) + '”: faltam ' + fmtMoney(remaining) + (per ? ' (cerca de ' + maxN + ' parcela(s) de ' + fmtMoney(per) + ')' : '') + '.</p>' +
      (per ? '<div class="field"><label for="dpN">Quantas parcelas você pagou?</label>' + installStepperHtml('dpN', 'n') + '</div>' : '') +
      '<div class="field"><label for="dpAmount">Valor pago</label><span class="money-input"><span>R$</span><input id="dpAmount" name="amount" type="text" data-money autocomplete="off" inputmode="numeric" value="' + money(per ? Math.min(per, remaining) : remaining) + '"></span>' +
        (per ? '<span class="field-hint">Muda sozinho com o número de parcelas; ajuste se pagou com juros ou desconto.</span>' : '') + '</div>' +
      accountSelectHtml('dpAcc', 'acc', 'De onde saiu o dinheiro?') +
      '<label class="check"><input type="checkbox" name="expense" checked> Contar como gasto do mês (categoria Dívidas)</label>' +
      '<p class="tip-box" id="dpEffect" aria-live="polite"></p>',
    submitLabel: 'Registrar',
    onOpen: function(modal){
      var amount = qs('#dpAmount', modal), nIn = qs('#dpN', modal);
      if (nIn){ nIn.max = maxN; nIn.addEventListener('input', function(){ if (Number(nIn.value) > maxN) nIn.value = maxN; amount.value = money(Math.min(remaining, per * Number(nIn.value))); effect(); }); }
      function effect(){
        var v = money(amount.value), acc = qs('#dpAcc', modal), accName = acc && acc.value ? acc.options[acc.selectedIndex].text : '';
        qs('#dpEffect', modal).innerHTML = '<strong>O que vai acontecer:</strong> ' + (v > 0 ? fmtMoney(v) : 'o valor') + ' abate da dívida' + (nIn && Number(nIn.value) > 1 ? ' (' + nIn.value + ' parcelas)' : '') +
          (accName ? '; sai do saldo de ' + escapeHtml(accName) : '; não mexe no saldo de nenhuma conta') +
          (qs('input[name=expense]', modal).checked ? '; conta como gasto do mês.' : '; não conta como gasto do mês.');
      }
      modal.addEventListener('input', effect); modal.addEventListener('change', effect); effect();
    },
    onSubmit: function(form){
      var v = money(form.amount.value);
      if (!(v > 0)) return {error:'Informe um valor maior que zero.'};
      if (v > remaining + 0.001) return {error:'O valor não pode passar de ' + fmtMoney(remaining) + '.'};
      return {amount: v, n: form.n ? clampInstall(form.n.value) : 1, asExpense: form.expense.checked, accountId: form.acc ? (form.acc.value || null) : null};
    }
  });
  if (!a || !a.amount) return;
  var txId = null;
  if (a.asExpense || a.accountId){
    var tx = {type:'expense', amount:a.amount, category:'dividas', categoryLabel: catLabel('dividas', 'expense'), date: todayKey(), description:'Pagamento: ' + d.name + (a.n > 1 ? ' (' + a.n + ' parcelas)' : ''),
      paymentMethod: a.accountId ? 'conta' : null, accountId: a.accountId, cardId: null, voucherId: null, debtId: d.id, createdAt: Date.now()};
    if (!a.asExpense) tx.outsideTotals = true;
    var saved = await Store.add(k(), 'transactions', tx);
    State.transactions.unshift(saved); sortTransactions();
    txId = saved.id;
  }
  var pays = (d.payments || []).concat([{id: uid(), date: todayKey(), amount: a.amount, n: a.n, accountId: a.accountId, asExpense: a.asExpense, txId: txId}]);
  var newPaid = debtPay(d, a.amount);
  await Store.update(k(), 'debts', id, {paidAmount: newPaid, payments: pays});
  d.paidAmount = newPaid; d.payments = pays;
  await rowDone('#debtGrid [data-debt-pay="' + CSS.escape(d.id) + '"]', debtLeft(d) <= 0);
  renderAll();
  toast('Pagamento de ' + fmtMoney(a.amount) + ' registrado em “' + d.name + '”.');
  if (d.shared && d.shared.sid) await notifyDebtPayment(d, pays[pays.length - 1]);
}

// Histórico de pagamentos/recebimentos com "Desfazer" (o registro fica, marcado como desfeito).
// who: a quem você paga (dívida) ou quem te paga (A receber), para cada linha dizer quem pagou.
export function paymentLogHtml(list, kind, ownerId, who){
  if (!list || !list.length) return '';
  var first = String(who || '').trim().split(' ')[0];
  return '<details class="budget-details pay-log"><summary>' + (kind === 'debt' ? 'Pagamentos' : 'Recebimentos') + ' (' + list.length + ')' + icon('chevron-right') + '</summary>' +
    list.slice().reverse().map(function(p){
      var acc = p.accountId ? accountName(p.accountId) : 'sem conta';
      var by = kind === 'debt' ? (p.fromShared ? '' : 'você pagou' + (first ? ' a ' + first : '') + ' · ') :
        (p.fromInvoices ? '' : (first ? first + ' pagou' : 'recebido') + ' · ');
      var how = by + (kind === 'debt' ? (p.fromShared ? 'registrado por ' + p.fromShared : p.asExpense ? 'gasto do mês' : 'não contou como gasto') :
        (p.fromInvoices ? 'parcelas que já passaram pelas faturas' : p.asIncome ? 'ganho do mês' : 'devolução'));
      if (kind === 'recv' && p.fromShared) how += ' · avisado por ' + p.fromShared;
      if (kind === 'debt' && p.sharedEvent && !p.fromShared && !p.undone) how += ' · aviso enviado';
      if (p.rejected) how += ' · a outra pessoa disse que não recebeu';
      return '<div class="list-row' + (p.undone ? ' undone' : '') + '"><div class="tx-main"><div class="tx-desc tabular">' + (p.amount < 0 ? '− ' + fmtMoney(-p.amount) : fmtMoney(p.amount)) + (p.n > 1 ? ' · ' + p.n + ' parcelas' : '') + '</div>' +
        '<div class="tx-meta">' + formatDateBr(p.date) + ' · ' + escapeHtml(acc) + ' · ' + how + (p.undone ? ' · desfeito em ' + formatDateBr(p.undone) : '') + '</div></div>' +
        (p.undone || (kind === 'debt' && p.fromShared) ? '' : '<button class="btn btn-ghost btn-sm" type="button" data-pay-undo="' + kind + ':' + escapeHtml(ownerId) + ':' + escapeHtml(p.id) + '">Desfazer</button>') + '</div>';
    }).join('') + '</details>';
}
export async function undoPayment(ref, silent){
  var parts = ref.split(':'), kind = parts[0], owner = findById(kind === 'debt' ? State.debts : State.receivables, parts[1]);
  var p = owner && (owner.payments || []).filter(function(x){ return x.id === parts[2]; })[0];
  if (!p || p.undone) return;
  if (!silent && !(await confirmAction({title: 'Desfazer este ' + (kind === 'debt' ? 'pagamento' : 'recebimento') + '?', danger: false, confirmLabel: 'Desfazer',
    message: fmtMoney(p.amount) + ' de ' + formatDateBr(p.date) + ' volta a ' + (kind === 'debt' ? 'faltar na dívida' : 'faltar receber') + (p.txId ? ', e o lançamento ligado a ele sai do “Extrato”' : '') + '. O registro fica no histórico, marcado como desfeito. Depois, registre de novo com os dados certos.'}))) return;
  if (p.txId && findById(State.transactions, p.txId)){
    await Store.remove(k(), 'transactions', p.txId);
    State.transactions = State.transactions.filter(function(t){ return t.id !== p.txId; });
  }
  var pays = owner.payments.map(function(x){ return x.id === p.id ? Object.assign({}, x, {undone: todayKey()}) : x; });
  var patch = {payments: pays};
  if (kind === 'debt') patch.paidAmount = money(Math.max(0, Number(owner.paidAmount || 0) - p.amount));
  else patch.receivedAmount = money(Math.max(0, Number(owner.receivedAmount || 0) - p.amount));
  await Store.update(k(), kind === 'debt' ? 'debts' : 'receivables', owner.id, patch);
  Object.assign(owner, patch);
  if (!silent){ renderAll(); toast((kind === 'debt' ? 'Pagamento' : 'Recebimento') + ' desfeito.'); }
  // Cobrança compartilhada: avisa o outro lado.
  if (kind === 'debt') await notifyDebtUndo(owner, p);
  else await notifyReceipt(owner, p.amount, true);
}

// Editar dívida: nome, a quem você deve, tipo e parcela mensal (valores pagos ficam no histórico).
export async function editDebt(id){
  var d = findById(State.debts, id);
  if (!d) return;
  var a = await openModal({
    title: 'Editar dívida',
    body: '<div class="field"><label for="edName">Nome</label><input id="edName" name="name" type="text" maxlength="50" value="' + escapeHtml(d.name) + '"></div>' +
      '<div class="field"><label for="edCreditor">A quem você deve</label><input id="edCreditor" name="creditor" type="text" list="peopleList" autocomplete="off" maxlength="50" value="' + escapeHtml(d.creditor || '') + '" placeholder="Ex: Banco X, João">' +
        '<span class="field-hint">As dívidas com o mesmo nome ficam juntas, com o total que você deve a cada um.</span></div>' +
      '<div class="field"><label for="edKind">Tipo</label><select id="edKind" name="kind">' + optionsHtml(DEBT_KINDS, d.kind) + '</select></div>' +
      '<div class="field"><label for="edMonthly">Parcela mensal (opcional)</label><span class="money-input"><span>R$</span><input id="edMonthly" name="monthly" type="text" data-money autocomplete="off" inputmode="numeric" value="' + (Number(d.monthlyPayment) || '') + '"></span></div>',
    onSubmit: function(form){
      var name = form.name.value.trim();
      if (!name) return {error: 'Informe o nome da dívida.'};
      return {name: name, creditor: form.creditor.value.trim(), kind: form.kind.value, monthlyPayment: Math.max(0, money(form.monthly.value || 0))};
    }
  });
  if (!a) return;
  await Store.update(k(), 'debts', d.id, a);
  Object.assign(d, a);
  renderDebts(); renderDashboard();
  toast('Dívida atualizada.');
}
// Editar "Me devem": nome da pessoa, descrição e WhatsApp. O novo nome vale também nas compras
// ligadas ("Pago por …", divididas) e na cobrança compartilhada.
export async function editReceivable(id){
  var r = findById(State.receivables, id);
  if (!r) return;
  var a = await openModal({
    title: 'Editar “Me devem”',
    body: '<div class="field"><label for="erPerson">Quem te deve</label><input id="erPerson" name="person" type="text" list="peopleList" autocomplete="off" maxlength="50" value="' + escapeHtml(r.person) + '">' +
        '<span class="field-hint">Para juntar com outra pessoa da lista, use exatamente o mesmo nome.</span></div>' +
      '<div class="field"><label for="erDesc">Descrição (opcional)</label><input id="erDesc" name="desc" type="text" maxlength="60" value="' + escapeHtml(r.description || '') + '"></div>' +
      '<div class="field"><label for="erPhone">WhatsApp (opcional)</label><input id="erPhone" name="phone" type="tel" maxlength="20" value="' + escapeHtml(r.phone || '') + '" placeholder="(11) 98888-7777"></div>',
    onSubmit: function(form){
      var person = form.person.value.trim();
      if (!person) return {error: 'Informe quem te deve.'};
      if (whatsappNumber(form.phone.value) === null) return {error: 'Confira o WhatsApp: use DDD e número, por exemplo (11) 98888-7777.'};
      return {person: person, description: form.desc.value.trim(), phone: form.phone.value.trim()};
    }
  });
  if (!a) return;
  var renamed = a.person !== r.person;
  await Store.update(k(), 'receivables', r.id, a);
  Object.assign(r, a);
  if (renamed){
    var touched = State.transactions.filter(function(t){
      return (t.forOther && t.forOther.receivableId === r.id) || (t.split && t.split.people.some(function(p){ return p.receivableId === r.id; }));
    });
    var updates = touched.map(function(t){
      var partial = {};
      if (t.forOther && t.forOther.receivableId === r.id) partial.forOther = Object.assign({}, t.forOther, {person: a.person});
      if (t.split) partial.split = Object.assign({}, t.split, {people: t.split.people.map(function(p){ return p.receivableId === r.id ? Object.assign({}, p, {person: a.person}) : p; })});
      return {id: t.id, partial: partial};
    });
    if (updates.length) await Store.updateMany(k(), 'transactions', updates);
    updates.forEach(function(u){ Object.assign(findById(State.transactions, u.id), u.partial); });
    if (r.sharedId && Store.sharedSave){ var row = sharedRowOf(r.sharedId); saveSharedRow(r, row && row.pix || '').catch(function(){}); }
  }
  renderAll();
  toast(renamed ? 'Nome atualizado para ' + a.person + '.' : 'Atualizado.');
}

/* ---------- A receber ---------- */

// Mostra no formulário só o que vale para o que foi escolhido (parcelas, cartão).
export function syncRecvForm(){
  var n = clampInstall(document.getElementById('recvInstall').value);
  var perMode = n > 1 && qs('input[name=recvMode][value=parcela]').checked;
  var typed = money(document.getElementById('recvTotal').value);
  document.getElementById('recvModeField').hidden = n <= 1;
  document.getElementById('recvTotalLabel').textContent = n <= 1 ? 'Valor' : (perMode ? 'Valor de cada parcela' : 'Valor total');
  document.getElementById('recvDueLabel').textContent = n <= 1 ? 'Combinado para' : '1ª parcela em';
  document.getElementById('recvInstallHint').textContent = installHint(n, perMode ? money(typed * n) : typed);
  var onCard = document.getElementById('recvKind').value === 'cartao';
  var linked = onCard && !!document.getElementById('recvLink').value;
  document.getElementById('recvCardField').hidden = !onCard || !State.cards.length;
  document.getElementById('recvLinkField').hidden = !onCard || !document.getElementById('recvLink').options.length || document.getElementById('recvLink').options.length < 2;
  document.getElementById('recvLaunchField').hidden = !onCard || !State.cards.length || linked;
  // Ligado a uma compra já lançada: cartão, valor e parcelas vêm dela.
  ['recvCard', 'recvTotal', 'recvInstall'].forEach(function(id){ document.getElementById(id).disabled = linked; });
  qsa('#recvForm [data-for="recvInstall"]').forEach(function(b){ b.disabled = linked; });
}
// Cartão sugerido: o último escolhido aqui ou, se não houver, o da compra mais recente no cartão.
export function populateRecvCards(){
  var sel = document.getElementById('recvCard');
  // Mantém o que a pessoa escolheu agora; senão, o último escolhido antes ou o da compra mais recente.
  var prev = (sel.dataset.chosen && sel.value) || getPrefs().recvCard;
  if (!findById(State.cards, prev)){
    var last = State.transactions.filter(function(t){ return t.paymentMethod === 'cartao' && findById(State.cards, t.cardId); })
      .sort(function(a, b){ return (b.createdAt||0) - (a.createdAt||0); })[0];
    prev = last ? last.cardId : '';
  }
  sel.innerHTML = optionsHtml(State.cards.map(function(c){ return {id: c.id, label: c.name}; }), prev);
  populateRecvLinks();
  syncRecvForm();
}
// Compras que podem virar "A receber" (ainda não ligadas a ninguém), mais recentes primeiro.
// anyPay: inclui gastos em conta, Pix e vale (para ligar "A receber" antigos); senão, só cartão.
export function recvLinkCandidates(anyPay){
  var out = [], seen = {}, since = shiftMonthKey(monthKeyOf(todayKey()), anyPay ? -12 : -4) + '-01';
  State.transactions.forEach(function(t){
    if (t.type !== 'expense' || t.forOther || t.writeOff || t.debtId) return;
    if (!anyPay && (t.paymentMethod !== 'cartao' || !findById(State.cards, t.cardId))) return;
    if (t.installment){
      var gid = t.installment.group;
      if (seen[gid]) return;
      seen[gid] = true;
      var items = State.transactions.filter(function(x){ return x.installment && x.installment.group === gid; }).sort(function(a, b){ return a.installment.n - b.installment.n; });
      if (!anyPay && items[items.length - 1].date < todayKey()) return;
      out.push({id: 'g:' + gid, items: items, date: purchaseDateOf(items[0]), label: t.installment.baseDescription + ' · ' + items.length + 'x de ' + fmtMoney(items[items.length - 1].amount)});
    } else if (t.date >= since){
      out.push({id: 't:' + t.id, items: [t], date: t.date, label: (t.description || catLabel(t.category, 'expense')) + ' · ' + fmtMoney(t.amount)});
    }
  });
  return out.sort(function(a, b){ return b.date.localeCompare(a.date); }).slice(0, anyPay ? 80 : 40).map(function(c){
    var pay = paymentLabel(c.items[0]);
    c.total = sumMoney(c.items, function(t){ return t.amount; });
    c.createdAt = c.items[0].createdAt || 0;
    c.label += (pay ? ' · ' + pay : '') + ' · ' + formatDateBr(c.date);
    return c;
  });
}
export function populateRecvLinks(){
  var sel = document.getElementById('recvLink'), prev = sel.value;
  var list = recvLinkCandidates();
  sel.innerHTML = optionsHtml([{id: '', label: 'Nenhuma: vou informar os dados'}].concat(list), list.some(function(c){ return c.id === prev; }) ? prev : '');
}
export function recvLinkOf(id){ return recvLinkCandidates().filter(function(c){ return c.id === id; })[0] || null; }

export function renderReceivables(){
  populateRecvCards();
  renderPeopleList();
  renderCommitTop();
  var grid = document.getElementById('recvGrid'), bulk = document.getElementById('recvBulk');
  bulk.innerHTML = '';
  if (!State.receivables.length){ grid.innerHTML = '<p class="empty-state card">' + icon('people') + 'Ninguém te deve nada por aqui. Quando emprestar dinheiro ou alguém usar seu cartão, toque em “Anotar quem me deve”.</p>'; return; }
  var items = State.receivables.slice().sort(function(a,b){
    var ad = recvRemaining(a) <= 0, bd = recvRemaining(b) <= 0;
    return (ad - bd) || (URGENCY_RANK[urgencyOf(a)] - URGENCY_RANK[urgencyOf(b)]) || String(recvNextDue(a)||'9999').localeCompare(String(recvNextDue(b)||'9999'));
  });
  // Agrupado por pessoa: um bloco por nome (sem diferenciar maiúscula e acento), com o total que falta.
  var groups = {}, order = [];
  items.forEach(function(r){
    var key = fold(String(r.person || '').trim());
    if (!groups[key]){ groups[key] = {name: String(r.person || '').trim(), list: []}; order.push(key); }
    groups[key].list.push(r);
  });
  var openAll = State.receivables.filter(function(r){ return !r.forgiven && recvRemaining(r) > 0.004; });
  if (openAll.length > 1) bulk.innerHTML = '<button class="btn btn-ghost btn-sm" type="button" data-recv-get-all="" title="Registrar todos os recebimentos de uma vez">Recebi de todos (' + openAll.length + ')</button>';
  var sums = {};
  grid.innerHTML = order.map(function(key){
    var g = groups[key], open = g.list.filter(function(r){ return recvRemaining(r) > 0; }), who = escapeHtml(g.name);
    var late = open.filter(function(r){ var d = recvNextDue(r); return d && d < todayKey(); }).length;
    var meta = (g.list.length > 1 || !open.length ? plural(g.list.length, 'registro', 'registros') + ' · ' : '') + (open.length ? open.length + ' em aberto' : 'tudo recebido') + (late ? ' · <strong class="neg-text">' + plural(late, 'atrasado', 'atrasados') + '</strong>' : '');
    sums['r:' + key] = open.length ? sumMoney(open, recvRemaining) : sumMoney(g.list, function(r){ return r.totalAmount; });
    return '<section class="person-group card' + (open.length ? '' : ' all-done') + '" aria-label="' + who + ' te deve">' +
      personHead(g.name, meta, open.length ? '<span class="sr-only">' + who + ' </span>te deve' : 'Tudo recebido', sums['r:' + key], 'r:' + key,
        open.length > 1 ? '<button class="btn btn-ghost btn-sm" type="button" data-recv-charge-all="' + escapeHtml(key) + '">' + icon('chat') + 'Cobrar tudo</button><button class="btn btn-ghost btn-sm" type="button" data-recv-get-all="' + escapeHtml(key) + '">' + icon('check') + 'Recebi tudo</button>' : '') +
      '<div class="debt-grid person-items">' + listWithDone(g.list, function(r){ return r.forgiven || recvRemaining(r) <= 0; }, recvCardHtml, 'Recebidos', 'recv:' + key, grid) + '</div></section>';
  }).join('');
  countPeople(grid, sums);
  if (State.receivables.some(function(r){ return !r.forgiven && recvBehind(r); })) setTimeout(autoSyncReceivables, 0);
}

// Parcelas da compra ligada a este "A receber" (paga pela pessoa ou a parte dela numa dividida) e quantas
// já passaram pelas faturas do cartão (vencimento antes de hoje, ou acertadas antes do cadastro).
export function recvHistory(r){
  var parts = State.transactions.filter(function(t){
    return t.type === 'expense' && ((t.forOther && t.forOther.receivableId === r.id) || (t.split && t.split.people.some(function(p){ return p.receivableId === r.id; })));
  });
  if (!parts.length) return null;
  function share(t){
    if (t.forOther) return Number(t.amount);
    var p = t.split.people.filter(function(x){ return x.receivableId === r.id; })[0];
    return Number(t.amount) * p.amount / Number(t.split.total);
  }
  var today = todayKey();
  var passed = parts.filter(function(t){
    if (t.installment && t.installment.settled) return true;
    var c = t.paymentMethod === 'cartao' && findById(State.cards, t.cardId);
    return c ? Cards.invoiceDates(Cards.txInvoiceKey(t, c), c).due < today : t.date < today;
  });
  return {count: parts.length, passed: passed.length, passedAmount: money(sumMoney(passed, share)), total: money(sumMoney(parts, share))};
}
// O que está registrado como recebido ficou para trás das faturas? (ex.: compra antiga ligada depois)
export function recvBehind(r){
  var h = recvHistory(r);
  if (!h || !h.passed || r.forgiven) return null;
  if ((r.syncedParcels || 0) >= h.passed) return null;
  if (r.priorSettled && h.passed <= Number(r.priorSettled.count || 0)) return null;   // a pessoa já escolheu (ex.: “ainda me deve”)
  if (Number(r.receivedAmount || 0) + 0.005 >= h.passedAmount) return null;
  return h;
}
// Atualiza "Me devem" pelo histórico da compra: as parcelas que já passaram pelas faturas foram devolvidas
// (contam como recebidas, com registro no histórico) ou ainda estão em aberto (só deixa de alertar).
export async function syncReceivable(id){
  var r = findById(State.receivables, id), h = recvHistory(r);
  if (!h || !h.passed){ toast('Nenhuma parcela dessa compra passou pelas faturas ainda.'); return; }
  var a = await openModal({
    title: 'Atualizar pelas faturas',
    body: '<p>Da compra ligada a ' + escapeHtml(r.person) + ', <strong>' + h.passed + ' de ' + h.count + ' parcela(s)</strong> já passaram pelas faturas do cartão (<strong class="tabular">' + fmtMoney(h.passedAmount) + '</strong>).</p>' +
      '<fieldset class="radio-group"><legend>' + escapeHtml(r.person) + '…</legend>' +
        '<label class="check"><input type="radio" name="prior" value="paid" checked> já me devolveu essas parcelas</label>' +
        '<label class="check"><input type="radio" name="prior" value="owed"> ainda me deve essas parcelas</label></fieldset>' +
      '<p class="field-hint">“Já devolveu” marca o valor como recebido (devolução, sem mexer no saldo de nenhuma conta) e fica no histórico de recebimentos.</p>',
    submitLabel: 'Atualizar',
    onSubmit: function(form){ return {paid: form.prior.value === 'paid'}; }
  });
  if (!a) return;
  var patch = {syncedParcels: h.passed, priorSettled: {count: h.passed, amount: h.passedAmount, paid: a.paid}};
  var delta = money(h.passedAmount - Number(r.receivedAmount || 0));
  if (a.paid && delta > 0){
    patch.receivedAmount = money(Math.min(Number(r.totalAmount), Number(r.receivedAmount || 0) + delta));
    patch.payments = (r.payments || []).concat([{id: uid(), date: todayKey(), amount: delta, accountId: null, asIncome: false, txId: null, fromInvoices: true}]);
  }
  await Store.update(k(), 'receivables', r.id, patch);
  Object.assign(r, patch);
  renderAll();
  toast(a.paid ? 'Atualizado: ' + h.passed + ' parcela(s) marcadas como devolvidas.' : 'Atualizado: as parcelas que já passaram continuam em aberto.');
}

export function recvCardHtml(r, only){
  var remaining = recvRemaining(r);
  var pct = r.totalAmount > 0 ? Math.min(1, Number(r.receivedAmount||0)/Number(r.totalAmount)) : 0;
  var done = remaining <= 0;
  var info = recvInstallInfo(r);
  var due = recvNextDue(r);
  var when = dueInfo(due), late = !done && !!when.late, kind = labelOf(RECV_KINDS, r.kind), name = r.description || kind + (info ? ' · ' + info.n + 'x' : ''), behind = !done && recvBehind(r);
  var rpend = r.sharedId ? pendingPaidEvents(sharedRowOf(r.sharedId)) : [];
  var parcel = info ? 'Parcela ' + info.next + ' de ' + info.n : '';
  var cc = compactCard('r', r.id, {name: name, amount: done ? r.totalAmount : remaining, pct: pct, late: late, only: only, attention: !done && (rpend.length > 0 || !!behind),
    detail: r.forgiven ? 'Não vai devolver' : done ? 'Recebido' : parcel ? parcel + (due ? ' · ' + when.text : '') : upFirst(when.text)});
  return '<div class="debt-card' + cc.cls + '">' + cc.sum +
    '<div class="budget-top"><h4>' + escapeHtml(name) + '</h4><span class="card-tags">' + (r.description ? '<span class="pill">' + escapeHtml(kind) + (info ? ' · ' + info.n + 'x' : '') + '</span>' : '') +
      (done ? '' : urgencySelectHtml('receivables', r, r.person)) + '</span></div>' +
    '<div class="dc-amount"><strong class="tabular">' + fmtMoney(done ? r.totalAmount : remaining) + '</strong></div>' +
    '<div class="card-actions recv-actions">' +
      (r.forgiven ? '<span class="status-pill warning">Não vai devolver (' + fmtMoney(r.forgivenAmount || 0) + ')</span>' :
        done ? '<span class="status-pill good">' + icon('check') + 'Recebido</span>' :
        '<button class="btn btn-ghost btn-sm" type="button" data-recv-charge="' + r.id + '">' + icon('chat') + 'Cobrar</button>' +
        '<button class="btn btn-primary btn-sm" type="button" data-recv-get="' + r.id + '" title="Registrar recebimento">Recebi<span class="sr-only">: registrar recebimento de ' + escapeHtml(r.person) + '</span></button>') +
      moreMenu((done || r.forgiven ? [] : ['<button type="button" data-recv-share="' + r.id + '" title="Link ou arquivo para a pessoa adicionar a cobrança no Grana Leve dela">' + icon('share') + 'Compartilhar cobrança</button>'])
        .concat(['<button type="button" data-recv-edit="' + r.id + '">' + icon('edit') + 'Editar nome e descrição</button>'])
        .concat(!r.linked && !r.forgiven && r.kind !== 'emprestimo' && !done ? ['<button type="button" data-recv-link="' + r.id + '" title="Para “A receber” anotados antes: escolha o gasto que você pagou pela pessoa">' + icon('card') + 'Ligar à compra</button>'] : [])
        .concat(!r.forgiven && !done ? ['<button type="button" data-recv-forgive="' + r.id + '">' + icon('flag') + 'Não vai devolver</button>'] : [])
        .concat(['<button type="button" class="danger" data-recv-del="' + r.id + '">' + icon('trash') + 'Excluir</button>'])) +
    '</div>' +
    '<div class="dc-rest">' +
      (done ? (info ? '<span class="tx-meta">' + info.n + ' parcelas de ' + fmtMoney(info.per) + ', todas recebidas</span>' : '') :
        '<span class="tx-meta dc-when">' + (info ? parcel + ' · ' + fmtMoney(recvNextAmount(r)) + (due ? ' · ' : '') : '') + (info && !due ? '' : '<span class="' + when.cls + '">' + (info ? when.text : upFirst(when.text)) + '</span>') + '</span>' +
        (recvCardLine(r) ? '<span class="tx-meta">' + recvCardLine(r) + '</span>' : '')) +
      (behind ? '<div class="sync-alert" role="note"><span><strong>' + behind.passed + ' de ' + plural(behind.count, 'parcela', 'parcelas') + '</strong> dessa compra já passaram pelas faturas (' +
        fmtMoney(behind.passedAmount) + '), mas o recebido está em ' + fmtMoney(r.receivedAmount || 0) + '.</span>' +
        '<button class="btn btn-primary btn-sm" type="button" data-recv-sync="' + r.id + '">Atualizar pelas faturas</button></div>' : '') +
      (r.priorSettled ? '<p class="prior-note">Compra de ' + fmtMoney(r.totalAmount) + (info ? ' em ' + info.n + 'x' : '') + ': ' +
        (r.priorSettled.count === 1 ? 'a 1ª parcela' : 'as ' + r.priorSettled.count + ' primeiras parcelas') + ' (' + fmtMoney(r.priorSettled.amount) + ') já tinham vencido antes do cadastro e ' +
        (r.priorSettled.paid ? (r.priorSettled.count === 1 ? 'já foi acertada.' : 'já foram acertadas.') : (r.priorSettled.count === 1 ? 'ainda está em aberto.' : 'ainda estão em aberto.')) + '</p>' : '') +
      sharedRecvHtml(r) +
      paidBarHtml(r.receivedAmount, r.totalAmount, pct, done, 'Recebido') +
      paymentLogHtml(r.payments, 'recv', r.id, r.person) +
    '</div></div>';
}

// "A receber" antigo (de antes do vínculo): liga a um gasto já lançado. O gasto passa a ser "pago por"
// essa pessoa e, se quiser, os recebimentos antigos dela viram devolução (para não contar como ganho).
export async function linkReceivable(id){
  var r = findById(State.receivables, id);
  var cands = recvLinkCandidates(true);
  if (!cands.length){ toast('Nenhum gasto disponível para ligar nos últimos 12 meses.'); return; }
  // Sugestão: mesmo valor, lançado perto do momento em que o "A receber" foi criado.
  var best = cands.filter(function(c){ return Math.abs(c.total - Number(r.totalAmount)) < 0.005; })
    .sort(function(a, b){ return Math.abs(a.createdAt - (r.createdAt||0)) - Math.abs(b.createdAt - (r.createdAt||0)); })[0];
  var olds = State.transactions.filter(function(t){ return t.type === 'income' && !t.refund && t.category === 'recebimento' &&
    (t.receivableId === r.id || (!t.receivableId && t.description === 'Recebido de ' + r.person && (t.createdAt||0) >= (r.createdAt||0))); });
  var a = await openModal({
    title: 'Ligar à compra',
    body: '<p>Escolha o gasto que você pagou por ' + escapeHtml(r.person) + '. Ele sai dos seus gastos e ganha a etiqueta “Pago por ' + escapeHtml(r.person) + '”.</p>' +
      '<div class="field"><label for="lkTx">Gasto</label><select id="lkTx" name="tx">' +
        optionsHtml(cands.map(function(c){ return {id: c.id, label: (best && c.id === best.id ? '★ ' : '') + c.label}; }), best ? best.id : cands[0].id) + '</select>' +
        (best ? '<span class="field-hint">★ Sugestão: mesmo valor (' + fmtMoney(best.total) + '), lançado perto de quando você anotou o “A receber”.</span>' : '') + '</div>' +
      (olds.length ? '<label class="check"><input type="checkbox" name="refund" checked> Marcar ' + olds.length + ' recebimento(s) já registrado(s) de ' + escapeHtml(r.person) + ' (' +
        fmtMoney(sumMoney(olds, function(t){ return t.amount; })) + ') como devolução, para não contarem como ganho</label>' : ''),
    submitLabel: 'Ligar',
    onSubmit: function(form){ return {id: form.tx.value, refund: !!(form.refund && form.refund.checked)}; }
  });
  if (!a) return;
  var c = cands.filter(function(x){ return x.id === a.id; })[0];
  var fo = {forOther: {person: r.person, receivableId: r.id}};
  await Store.updateMany(k(), 'transactions', c.items.map(function(t){ return {id: t.id, partial: fo}; }));
  c.items.forEach(function(t){ Object.assign(t, fo); });
  if (a.refund){
    var rf = {refund: true, receivableId: r.id};
    await Store.updateMany(k(), 'transactions', olds.map(function(t){ return {id: t.id, partial: rf}; }));
    olds.forEach(function(t){ Object.assign(t, rf); });
  }
  var patch = {linked: true, category: c.items[0].category};
  if (c.items[0].paymentMethod === 'cartao') patch.cardId = c.items[0].cardId;
  await Store.update(k(), 'receivables', r.id, patch); Object.assign(r, patch);
  renderAll();
  toast('Ligado: o gasto agora é “pago por ' + r.person + '”' + (a.refund && olds.length ? ' e os recebimentos antigos viraram devolução.' : '.'));
  // Compra antiga: as parcelas que já passaram pelas faturas são registradas sozinhas (com “Desfazer”).
  if (recvBehind(r)) await autoSyncReceivables();
}

// "Cartão Inter · parcela 2 de 3 · fatura de novembro de 2026" (compra feita no seu cartão).
export function recvCardLine(r){
  var c = r.cardId && findById(State.cards, r.cardId);
  if (!c) return '';
  var info = recvInstallInfo(r), due = recvNextDue(r);
  return 'Cartão ' + escapeHtml(c.name) + (info ? ' · parcela ' + info.next + ' de ' + info.n : '') + (due ? ' · fatura de ' + monthLabelOf(due.slice(0, 7)) : '');
}
export async function receiveReceivable(id){
  var r = findById(State.receivables, id);
  var remaining = recvRemaining(r);
  var info = recvInstallInfo(r);
  var suggested = info ? recvNextAmount(r) : remaining;   // a 1ª parcela leva os centavos que sobram
  var refundDefault = recvDefaultRefund(r);
  // Duas perguntas separadas: para onde foi o dinheiro e se ele conta como ganho.
  var a = await openModal({
    title: 'Registrar recebimento',
    body: '<p>' + escapeHtml(r.person) + ' te deve ' + fmtMoney(remaining) + (info ? '. Próxima: parcela ' + info.next + ' de ' + info.n : '') + '.</p>' +
      (recvCardLine(r) ? '<p class="tip-box">' + icon('card') + ' ' + recvCardLine(r) + '</p>' : '') +
      (info ? '<fieldset class="radio-group"><legend>Quanto entrou?</legend>' +
          '<label class="check"><input type="radio" name="mode" value="parcela" checked> Valor da parcela (' + fmtMoney(suggested) + ')</label>' +
          '<label class="check"><input type="radio" name="mode" value="outro"> Outro valor (a mais, a menos ou várias parcelas)</label>' +
        '</fieldset>' : '') +
      '<div class="field" id="rcvOtherField"' + (info ? ' hidden' : '') + '><label for="rcvOther">Valor recebido</label><span class="money-input"><span>R$</span><input id="rcvOther" name="amount" type="text" data-money autocomplete="off" inputmode="numeric" value="' + (info ? '' : remaining) + '"></span></div>' +
      (State.accounts.length ? accountSelectHtml('rcvAcc', 'acc', 'Para onde foi o dinheiro?') : '') +
      '<fieldset class="radio-group"><legend>Como contar?</legend>' +
        '<label class="check"><input type="radio" name="as" value="refund"' + (refundDefault ? ' checked' : '') + '> Devolução: é dinheiro meu voltando (empréstimo ou algo que paguei pela pessoa). Não conta como ganho.</label>' +
        '<label class="check"><input type="radio" name="as" value="income"' + (refundDefault ? '' : ' checked') + '> Ganho do mês: é dinheiro novo (venda, serviço, acerto combinado).</label>' +
      '</fieldset>' +
      '<p class="tip-box" id="rcvEffect" aria-live="polite"></p>',
    submitLabel: 'Registrar',
    onOpen: function(modal){
      function value(){ var m = qs('input[name=mode]:checked', modal); return m && m.value === 'parcela' ? suggested : money(qs('#rcvOther', modal).value); }
      function effect(){
        var v = value(), acc = qs('#rcvAcc', modal), accName = acc && acc.value ? acc.options[acc.selectedIndex].text : '';
        var asIncome = qs('input[name=as]:checked', modal).value === 'income';
        qs('#rcvEffect', modal).innerHTML = '<strong>O que vai acontecer:</strong> ' + (v > 0 ? fmtMoney(v) : 'o valor') + ' sai do que ' + escapeHtml(r.person) + ' te deve' +
          (accName ? '; entra no saldo de ' + escapeHtml(accName) : '; não mexe no saldo de nenhuma conta') +
          (asIncome ? '; conta como ganho do mês.' : '; não conta como ganho (é devolução).');
      }
      modal.addEventListener('change', function(e){
        if (e.target.name === 'mode'){
          var other = e.target.value === 'outro';
          qs('#rcvOtherField', modal).hidden = !other;
          if (other) autoFocus(qs('#rcvOther', modal));
        }
        effect();
      });
      modal.addEventListener('input', effect);
      effect();
    },
    onSubmit: function(form){
      var v = info && form.mode.value === 'parcela' ? suggested : money(form.amount.value);
      if (!(v > 0)) return {error:'Informe um valor maior que zero.'};
      if (v > remaining + 0.001) return {error:'O valor não pode passar de ' + fmtMoney(remaining) + '.'};
      return {amount: v, asIncome: form.as.value === 'income', accountId: form.acc ? (form.acc.value || null) : null};
    }
  });
  if (!a || !a.amount) return;
  await recordReceipt(r, {amount: a.amount, date: todayKey(), accountId: a.accountId, asIncome: a.asIncome});
  await rowDone('#recvGrid [data-recv-get="' + CSS.escape(r.id) + '"]', recvRemaining(r) <= 0);
  renderAll();
  toast('Recebimento de ' + fmtMoney(a.amount) + ' registrado' + (a.asIncome ? ' como ganho.' : ' como devolução.'));
  notifyReceipt(r, a.amount, false);
}
// Registrar vários recebimentos de uma vez: de uma pessoa (key) ou de todas (key vazia). Cada um entra pelo valor que
// vence agora (a próxima parcela, ou o que falta), contado como devolução ou ganho conforme o tipo; um aviso permite desfazer tudo.
export async function receiveAll(key){
  var open = State.receivables.filter(function(r){ return !r.forgiven && recvRemaining(r) > 0.004 && (!key || fold(String(r.person || '').trim()) === key); });
  if (!open.length){ toast('Nada em aberto para registrar.'); return; }
  function amountOf(r){ var info = recvInstallInfo(r); return money(Math.min(recvRemaining(r), info ? recvNextAmount(r) : recvRemaining(r))); }
  var total = sumMoney(open, amountOf);
  var who = key ? String(open[0].person || '').trim() : open.length + ' registros';
  var a = await openModal({
    title: key ? 'Registrar tudo de ' + who : 'Registrar todos os recebimentos',
    body: '<p>Vai registrar <strong class="tabular">' + fmtMoney(total) + '</strong> em ' + open.length + (open.length === 1 ? ' recebimento' : ' recebimentos') + ':</p>' +
      '<ul class="link-tips">' + open.map(function(r){ return '<li>' + escapeHtml(r.person) + ' · ' + escapeHtml(r.description || labelOf(RECV_KINDS, r.kind)) + ': <strong class="tabular">' + fmtMoney(amountOf(r)) + '</strong></li>'; }).join('') + '</ul>' +
      (State.accounts.length ? accountSelectHtml('rcvAllAcc', 'acc', 'Para onde foi o dinheiro?') : '') +
      '<p class="field-hint">Cada um conta como devolução (dinheiro seu voltando) ou ganho, como já estava definido. Dá para desfazer logo depois.</p>',
    submitLabel: 'Registrar tudo',
    onSubmit: function(form){ return {accountId: form.acc ? (form.acc.value || null) : null}; }
  });
  if (!a) return;
  var done = [];
  for (var i = 0; i < open.length; i++){
    var r = open[i], amount = amountOf(r), before = (r.payments || []).length;
    await recordReceipt(r, {amount: amount, date: todayKey(), accountId: a.accountId, asIncome: !recvDefaultRefund(r)});
    done.push({id: r.id, payId: r.payments[before].id, amount: amount, r: r});
  }
  await Promise.all(done.map(function(d){ return rowDone('#recvGrid [data-recv-get="' + CSS.escape(d.id) + '"]', recvRemaining(d.r) <= 0); }));
  renderAll();
  toastAction(fmtMoney(sumMoney(done, function(d){ return d.amount; })) + ' registrados em ' + done.length + (done.length === 1 ? ' recebimento.' : ' recebimentos.'), 'Desfazer', async function(){
    for (var j = 0; j < done.length; j++) await undoPayment('recv:' + done[j].id + ':' + done[j].payId, true);
    renderAll();
    toast('Recebimentos desfeitos.');
  });
  done.forEach(function(d){ notifyReceipt(d.r, d.amount, false); });
}

// Automático: parcelas da compra que já passaram pelas faturas viram recebidas, sem perguntar (antes era preciso
// tocar em “Atualizar pelas faturas”). Um aviso com “Desfazer” aparece; desfeito, o alerta não volta sozinho.
var autoSyncing = false;
export async function autoSyncReceivables(){
  if (autoSyncing) return;
  autoSyncing = true;
  try {
    var done = [];
    for (var i = 0; i < State.receivables.length; i++){
      var r = State.receivables[i], h = (!r.forgiven && recvRemaining(r) > 0.004) ? recvBehind(r) : null;
      if (!h) continue;
      var delta = money(h.passedAmount - Number(r.receivedAmount || 0));
      var patch = {syncedParcels: h.passed, priorSettled: {count: h.passed, amount: h.passedAmount, paid: delta > 0}}, payId = null;
      if (delta > 0){
        payId = uid();
        patch.receivedAmount = money(Math.min(Number(r.totalAmount), Number(r.receivedAmount || 0) + delta));
        patch.payments = (r.payments || []).concat([{id: payId, date: todayKey(), amount: delta, accountId: null, asIncome: false, txId: null, fromInvoices: true, auto: true}]);
      }
      await Store.update(k(), 'receivables', r.id, patch);
      Object.assign(r, patch);
      if (payId) done.push({r: r, payId: payId, delta: delta});
    }
    if (!done.length) return;
    renderAll();
    var names = done.map(function(d){ return String(d.r.person || '').trim(); }).filter(function(n, idx, a){ return a.indexOf(n) === idx; }).join(', ');
    toastAction('Pelas faturas já pagas, registramos ' + fmtMoney(sumMoney(done, function(d){ return d.delta; })) + ' como devolvido por ' + names + '.', 'Desfazer', async function(){
      for (var j = 0; j < done.length; j++){
        await undoPayment('recv:' + done[j].r.id + ':' + done[j].payId, true);
        await Store.update(k(), 'receivables', done[j].r.id, {priorSettled: Object.assign({}, done[j].r.priorSettled, {paid: false})});
        done[j].r.priorSettled = Object.assign({}, done[j].r.priorSettled, {paid: false});
      }
      renderAll();
      toast('Registro automático desfeito.');
    });
  } finally { autoSyncing = false; }
}

// Grava um recebimento: lançamento (ganho, ou devolução que entrou numa conta) e histórico.
// extra: campos a mais no registro do histórico (ex.: o aviso de pagamento confirmado).
export async function recordReceipt(r, a){
  var txId = null;
  // Ganho: sempre vira lançamento. Devolução: só quando entra numa conta (para o saldo subir).
  if (a.asIncome || a.accountId){
    var tx = {type:'income', amount:a.amount, category:'recebimento', categoryLabel: catLabel('recebimento', 'income'), date: a.date || todayKey(),
      description: (a.asIncome ? 'Recebido de ' : 'Devolução de ') + r.person, paymentMethod:null, accountId: a.accountId, receivableId: r.id, createdAt: Date.now()};
    if (!a.asIncome) tx.refund = true;
    var saved = await Store.add(k(), 'transactions', tx);
    State.transactions.unshift(saved); sortTransactions();
    txId = saved.id;
  }
  var pays = (r.payments || []).concat([Object.assign({id: uid(), date: a.date || todayKey(), amount: a.amount, accountId: a.accountId, asIncome: a.asIncome, txId: txId}, a.extra || {})]);
  var newReceived = money(Math.min(Number(r.totalAmount), Number(r.receivedAmount||0) + a.amount));
  await Store.update(k(), 'receivables', r.id, {receivedAmount: newReceived, payments: pays});
  r.receivedAmount = newReceived; r.payments = pays;
}

// A pessoa não vai devolver o que falta: o "A receber" fecha e, se você quiser, o valor vira gasto seu.
export async function forgiveReceivable(id){
  var r = findById(State.receivables, id);
  var remaining = recvRemaining(r);
  var cat = r.category || 'outros';
  var a = await openModal({title: 'Não vai devolver?', submitLabel: 'Confirmar',
    body: '<p>' + escapeHtml(r.person) + ' não vai devolver os <strong class="tabular">' + fmtMoney(remaining) + '</strong> que faltam. O registro continua no histórico, marcado como “não vai devolver”.</p>' +
      '<label class="check"><input type="checkbox" name="own"' + (r.linked ? ' checked' : '') + '> Contar ' + fmtMoney(remaining) + ' como gasto meu (em ' + escapeHtml(catLabel(cat, 'expense')) + ')</label>' +
      '<p class="field-hint">Marque se o dinheiro saiu do seu bolso (você pagou ou emprestou). O lançamento não mexe em conta nem em cartão, porque o dinheiro já tinha saído antes.</p>',
    onSubmit: function(form){ return {extra: form.own.checked}; }
  });
  if (!a) return;
  await Store.update(k(), 'receivables', id, {forgiven: true, forgivenAmount: remaining, forgivenAt: todayKey()});
  r.forgiven = true; r.forgivenAmount = remaining; r.forgivenAt = todayKey();
  if (a.extra){
    // Só conta como gasto: o dinheiro já tinha saído no dia da compra, então não mexe em conta nem cartão.
    var saved = await Store.add(k(), 'transactions', {type:'expense', amount: remaining, category: cat, categoryLabel: catLabel(cat, 'expense'), date: todayKey(),
      description: 'Não devolvido por ' + r.person + (r.description ? ': ' + r.description : ''), paymentMethod: null, accountId: null, cardId: null, voucherId: null,
      writeOff: true, receivableId: r.id, createdAt: Date.now()});
    State.transactions.unshift(saved); sortTransactions();
  }
  renderAll();
  toast('Registrado: ' + r.person + ' não vai devolver.' + (a.extra ? ' O valor entrou nos seus gastos.' : ''));
}


// Cobrar uma pendência, ou todas as da mesma pessoa numa mensagem só ("Cobrar tudo").
export async function chargePerson(key){
  var list = State.receivables.filter(function(r){ return fold(String(r.person || '').trim()) === key && recvRemaining(r) > 0; });
  if (list.length) chargeReceivable(list[0].id, list);
}
export function chargeItem(r){
  var remaining = recvRemaining(r), info = recvInstallInfo(r), due = recvNextDue(r);
  return {what: info ? 'parcela ' + info.next + ' de ' + info.n + ', de ' + fmtMoney(recvNextAmount(r)) : fmtMoney(remaining),
    due: due ? (info ? 'combinada' : 'combinado') + ' para ' + formatDateFull(due) : ''};
}
// "Do mês": as parcelas que vencem até o fim do mês (inclusive atrasadas) ou, se nenhuma vence neste
// mês, a próxima parcela (descontando o que já entrou dela). Sem parcelas: o que falta, se vence até
// o fim do mês ou não tem data.
function monthCharge(r, key){
  var v = recvDueByMonth(r, key), info = recvInstallInfo(r), left = recvRemaining(r);
  if (v > 0 || !info || !(left > 0)) return {amount: v, count: recvDueCount(r, key)};
  return {amount: recvNextAmount(r), count: 1, next: true};
}
// Texto de uma pendência na cobrança (do mês ou o total em aberto).
function chargeLine(r, what, key){
  var info = recvInstallInfo(r), left = recvRemaining(r), due = recvNextDue(r);
  if (what === 'total') return fmtMoney(left) + (info ? ' (faltam ' + (info.n - info.paid) + ' de ' + info.n + ' parcelas)' : due ? ', combinado para ' + formatDateFull(due) : '');
  var m = monthCharge(r, key);
  if (!(m.amount > 0)) return 'nada para ' + monthLabelOf(key) + ' (em aberto: ' + fmtMoney(left) + ')';
  if (!info) return fmtMoney(m.amount) + (due ? ', combinado para ' + formatDateFull(due) : '');
  return (m.count > 1 ? m.count + ' parcelas (da ' + info.next + 'ª à ' + (info.next + m.count - 1) + 'ª de ' + info.n + '), ' : 'parcela ' + info.next + ' de ' + info.n + ', ') +
    fmtMoney(m.amount) + (due ? (m.count > 1 ? ', a primeira venceu em ' : ', combinada para ') + formatDateFull(due) : '');
}
export function chargeMessage(r, all, o){
  var first = (State.session.name || '').split(' ')[0], key = monthBounds(0).key, list = all && all.length > 1 ? all : [r];
  var amount = sumMoney(list, function(x){ return o.what === 'total' ? recvRemaining(x) : monthCharge(x, key).amount; });
  var msg;
  if (list.length > 1){
    msg = 'Oi, ' + r.person.split(' ')[0] + '! Tudo bem? Passando para lembrar o que ficou combinado' + (o.what === 'total' ? '' : ' para agora') + ':\n' +
      list.map(function(x){ return '• ' + (x.description || labelOf(RECV_KINDS, x.kind)) + ': ' + chargeLine(x, o.what, key); }).join('\n') +
      '\n' + (o.what === 'total' ? 'Total em aberto: ' : 'Total para agora: ') + fmtMoney(amount) + '.';
  } else {
    msg = 'Oi, ' + r.person.split(' ')[0] + '! Tudo bem? Passando para lembrar ' + (o.what === 'total' ? 'do total em aberto: ' : 'da ') +
      chargeLine(r, o.what, key) + (r.description ? ' (' + r.description + ')' : '') + '.';
  }
  if (o.pix && o.pixKey) msg += '\nSe preferir, pode mandar no Pix: ' + o.pixKey;
  if (o.link) msg += '\nPara acompanhar no Grana Leve: ' + o.link;
  return msg + '\nQuando puder, me avisa. Obrigado! ' + first;
}
export async function chargeReceivable(id, all){
  var r = findById(State.receivables, id);
  var list = all && all.length > 1 ? all : [r], key = monthBounds(0).key;
  var month = sumMoney(list, function(x){ return monthCharge(x, key).amount; }), total = sumMoney(list, recvRemaining);
  var onlyNext = list.every(function(x){ return !monthCharge(x, key).amount || monthCharge(x, key).next; });
  var prefs = getPrefs();
  var o = {what: month > 0 && month < total ? 'month' : 'total', pix: !!prefs.pixInCharge && !!prefs.pixKey, pixKey: prefs.pixKey || '', link: ''};
  var withLink = false;
  var linkPayload = null;   // preparado uma vez (pode criar a cobrança no servidor)
  async function linkFor(){
    if (!linkPayload) linkPayload = await sharePayloadFor(r, o.pix ? o.pixKey : '');
    return chargeLink(Object.assign({}, linkPayload, {pix: o.pix ? o.pixKey : undefined}));
  }
  var chosen = await openModal({
    title: 'Cobrar ' + r.person,
    body: '<fieldset class="option-cards charge-what"><legend>O que cobrar</legend>' +
        '<label class="option-card"><input type="radio" name="what" value="month"' + (o.what === 'month' ? ' checked' : '') + (month > 0 ? '' : ' disabled') + '>' +
          '<span><strong>' + (onlyNext && month > 0 ? 'Só a próxima parcela' : 'Só a deste mês') + ' · <span class="tabular">' + fmtMoney(month) + '</span></strong><small>' +
            (!(month > 0) ? 'Nada vence em ' + monthLabelOf(key) + '.' : onlyNext ? 'Nada vence em ' + monthLabelOf(key) + ': cobra a próxima parcela.' : 'O que vence até o fim de ' + monthLabelOf(key) + ' (com o que estiver atrasado). Numa compra no cartão, é a parcela da fatura do mês.') + '</small></span></label>' +
        '<label class="option-card"><input type="radio" name="what" value="total"' + (o.what === 'total' ? ' checked' : '') + '>' +
          '<span><strong>Total em aberto · <span class="tabular">' + fmtMoney(total) + '</span></strong><small>Tudo o que ainda falta' + (list.length > 1 ? ', somando as ' + list.length + ' pendências.' : '.') + '</small></span></label>' +
      '</fieldset>' +
      '<label class="check"><input type="checkbox" name="pix" id="chargePixOn"' + (o.pix ? ' checked' : '') + '> Incluir minha chave Pix</label>' +
      '<div class="field" id="chargePixField"' + (o.pix ? '' : ' hidden') + '><label for="chargePix">Chave Pix</label><input id="chargePix" name="pixKey" type="text" maxlength="77" autocomplete="off" value="' + escapeHtml(o.pixKey) + '" placeholder="CPF, e-mail, celular ou chave aleatória">' +
        '<span class="field-hint">Fica guardada para as próximas cobranças.</span></div>' +
      (list.length === 1 ? '<label class="check"><input type="checkbox" name="link" id="chargeLinkOn"> Incluir link para ' + escapeHtml(r.person.split(' ')[0]) + ' adicionar no Grana Leve dela</label>' : '') +
      '<div class="field"><label for="chargeMsg">Mensagem (pode editar)</label><textarea id="chargeMsg" name="msg" rows="' + (list.length > 1 ? 9 : 6) + '" maxlength="2000"></textarea></div>' +
      '<div class="field"><label for="chargePhone">WhatsApp da pessoa (opcional)</label><input id="chargePhone" name="phone" type="tel" maxlength="20" value="' + escapeHtml(r.phone||'') + '" placeholder="(11) 98888-7777"></div>' +
      '<div class="pdf-actions"><button type="button" class="btn btn-ghost btn-sm" data-charge="copy">Copiar mensagem</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-charge="pdf" title="Uma folha com o que está sendo cobrado, os valores e a chave Pix, para mandar à pessoa">' + icon('list') + 'Gerar PDF para enviar</button></div>',
    submitLabel: 'Abrir no WhatsApp', cancelLabel: 'Fechar',
    onOpen: function(root, close){
      async function sync(){
        o.what = (qs('input[name=what]:checked', root) || {}).value || 'total';
        o.pix = qs('#chargePixOn', root).checked;
        o.pixKey = qs('#chargePix', root).value.trim();
        qs('#chargePixField', root).hidden = !o.pix;
        withLink = !!(qs('#chargeLinkOn', root) && qs('#chargeLinkOn', root).checked);
        o.link = withLink ? await linkFor() : '';
        qs('#chargeMsg', root).value = chargeMessage(r, list, o);
      }
      // Mudar as opções refaz a mensagem; editar o texto não é desfeito até mudar uma opção.
      root.addEventListener('change', function(e){ if (e.target.id !== 'chargeMsg' && e.target.id !== 'chargePhone') sync(); });
      qs('#chargePix', root).addEventListener('input', sync);
      sync();
      // PDF: fecha esta janela e abre a do PDF (as janelas não ficam uma sobre a outra). A chave Pix é conferida e lembrada como no WhatsApp.
      qs('[data-charge="pdf"]', root).addEventListener('click', function(){
        var err = qs('[data-modal-error]', root), pixOn = qs('#chargePixOn', root).checked, pixKey = qs('#chargePix', root).value.trim();
        err.textContent = '';
        if (pixOn && !pixKey){ err.textContent = 'Digite a chave Pix ou desmarque “Incluir minha chave Pix”.'; return; }
        if (pixOn && pixKeyProblem(pixKey)){ err.textContent = pixKeyProblem(pixKey); return; }
        o.what = (qs('input[name=what]:checked', root) || {}).value || 'total'; o.pix = pixOn; o.pixKey = pixKey;
        setPref('pixKey', pixKey || getPrefs().pixKey || '');
        setPref('pixInCharge', pixOn);
        close({pdf: true});
      });
      qs('[data-charge="copy"]', root).addEventListener('click', function(){
        var text = qs('#chargeMsg', root).value;
        if (navigator.clipboard) navigator.clipboard.writeText(text).then(function(){ toast('Mensagem copiada.'); }, function(){ toast('Não foi possível copiar.'); });
      });
    },
    onSubmit: async function(form){
      if (form.pix.checked && !form.pixKey.value.trim()) return {error: 'Digite a chave Pix ou desmarque “Incluir minha chave Pix”.'};
      if (form.pix.checked && pixKeyProblem(form.pixKey.value)) return {error: pixKeyProblem(form.pixKey.value)};
      var phone = whatsappNumber(form.phone.value);
      if (phone === null) return {error: 'Confira o WhatsApp: use DDD e número, por exemplo (11) 98888-7777. Ou deixe em branco para escolher o contato no WhatsApp.'};
      if (withLink && r.sharedId) saveSharedRow(r, form.pix.checked ? form.pixKey.value.trim() : '').catch(function(){});
      setPref('pixKey', form.pixKey.value.trim() || getPrefs().pixKey || '');
      setPref('pixInCharge', form.pix.checked);
      if (phone !== whatsappNumber(r.phone) && form.phone.value.trim()){
        var ph = {phone: form.phone.value.trim()};
        await Store.updateMany(k(), 'receivables', list.map(function(x){ return {id: x.id, partial: ph}; }));
        list.forEach(function(x){ x.phone = ph.phone; });
      }
      window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(form.msg.value), '_blank', 'noopener');
      return true;
    }
  });
  if (chosen && chosen.pdf) await showChargePdf(chargePdfData(r, list, o));
}
// O que vai no PDF da cobrança: só o que está sendo cobrado agora (do mês ou o total em aberto), item por item.
export function chargePdfData(r, list, o){
  var key = monthBounds(0).key, whole = o.what === 'total';
  var rows = list.map(function(x){
    return {title: x.description || labelOf(RECV_KINDS, x.kind), detail: chargeLine(x, o.what, key), amount: whole ? recvRemaining(x) : monthCharge(x, key).amount};
  }).filter(function(row){ return row.amount > 0; });
  return {from: State.session ? State.session.name : '', person: r.person, scope: whole ? 'Total em aberto' : 'Deste mês (' + monthLabelOf(key) + ')',
    sum: sumMoney(rows, function(row){ return row.amount; }), openTotal: sumMoney(list, recvRemaining), rows: rows, pix: o.pix ? o.pixKey : ''};
}
// "Compartilhar" no cartão de "Me devem": link/arquivo para a pessoa aceitar no Grana Leve dela.
export function shareRecv(id){
  var r = findById(State.receivables, id), prefs = getPrefs();
  return shareReceivable(r, prefs.pixInCharge ? prefs.pixKey || '' : '');
}

// Eventos de Compromissos: formulários de dívida e de A receber.
export function wireCommitments(){
  document.getElementById('recvCard').addEventListener('change', function(e){ e.target.dataset.chosen = '1'; });
  document.getElementById('recvLink').addEventListener('change', function(e){
    var c = recvLinkOf(e.target.value);
    if (c){
      var first = c.items[0], card = findById(State.cards, first.cardId);
      document.getElementById('recvCard').value = first.cardId;
      document.getElementById('recvTotal').value = sumMoney(c.items, function(t){ return t.amount; });
      document.getElementById('recvInstall').value = c.items.length;
      qs('input[name=recvMode][value=total]').checked = true;
      document.getElementById('recvLaunch').checked = false;
      if (!document.getElementById('recvDesc').value) document.getElementById('recvDesc').value = first.installment ? first.installment.baseDescription : (first.description || '');
      if (!document.getElementById('recvDue').value) document.getElementById('recvDue').value = invoiceDates(invoiceKeyFor(first.date, card), card).due;
    }
    syncRecvForm();
  });

  document.getElementById('debtImportFile').addEventListener('change', function(e){
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) importChargeFile(f);
  });
  document.getElementById('debtForm').addEventListener('submit', async function(e){
    e.preventDefault();
    var name = document.getElementById('debtName').value.trim();
    var total = money(document.getElementById('debtTotal').value);
    var paid = Math.max(0, money(document.getElementById('debtPaid').value || 0));
    var installment = Math.max(0, money(document.getElementById('debtInstallment').value || 0));
    if (!name || !(total > 0)){ toast('Informe nome e valor total da dívida.'); return; }
    if (paid > total){ toast('O valor já pago não pode ser maior que o total.'); return; }
    var debt = {name:name, kind: document.getElementById('debtKind').value, creditor: document.getElementById('debtCreditor').value.trim(), totalAmount:total, paidAmount:paid, monthlyPayment:installment, urgency: document.getElementById('debtUrgency').value, createdAt:Date.now()};
    var saved = await Store.add(k(), 'debts', debt);
    State.debts.push(saved); markFresh(saved.id);
    e.target.reset();
    renderDebts(); renderDashboard();
    toast('Dívida “' + name + '” adicionada.');
  });

  document.getElementById('recvForm').addEventListener('submit', async function(e){
    e.preventDefault();
    var person = document.getElementById('recvPerson').value.trim();
    var typed = money(document.getElementById('recvTotal').value);
    var due = document.getElementById('recvDue').value;
    var kind = document.getElementById('recvKind').value;
    var desc = document.getElementById('recvDesc').value.trim();
    var n = clampInstall(document.getElementById('recvInstall').value);
    var perMode = n > 1 && qs('input[name=recvMode][value=parcela]').checked;
    if (!person || !(typed > 0)){ toast('Informe quem vai pagar e o valor.'); return; }
    if (!validDateStr(due)){ toast('Use uma data entre 1900 e 3000.'); return; }
    var total = perMode ? money(typed * n) : typed;
    var r = {person:person, kind: kind, description: desc, phone: document.getElementById('recvPhone').value.trim(), totalAmount: total, receivedAmount: 0, dueDate: due || null, urgency: document.getElementById('recvUrgency').value, createdAt: Date.now()};
    if (n > 1){ r.installments = n; r.installmentAmount = perMode ? typed : recvParts(total, n)[n - 1]; }
    // Compra feita no meu cartão: pode ser uma compra já lançada (fica ligada a ela) ou entrar agora
    // na fatura, já parcelada. Em qualquer caso o "A receber" guarda o cartão.
    var link = kind === 'cartao' ? recvLinkOf(document.getElementById('recvLink').value) : null;
    var usedCard = kind === 'cartao' ? findById(State.cards, link ? link.items[0].cardId : document.getElementById('recvCard').value) : null;
    var card = !link && usedCard && document.getElementById('recvLaunch').checked ? usedCard : null;
    if (usedCard){
      r.cardId = usedCard.id;
      setPref('recvCard', usedCard.id);
      if (!r.dueDate) r.dueDate = invoiceDates(invoiceKeyFor(link ? link.items[0].date : todayKey(), usedCard), usedCard).due;
    }
    if (card){ r.linked = true; r.category = 'compras'; }
    if (link){
      var items = link.items;
      r.linked = true; r.category = items[0].category;
      r.totalAmount = sumMoney(items, function(t){ return t.amount; });
      delete r.installments; delete r.installmentAmount;
      if (items.length > 1){ r.installments = items.length; r.installmentAmount = items[items.length - 1].amount; }
    }
    var saved = await Store.add(k(), 'receivables', r);
    State.receivables.push(saved); markFresh(saved.id);
    if (link){
      var fo = {forOther: {person: person, receivableId: saved.id}};
      await Store.updateMany(k(), 'transactions', link.items.map(function(t){ return {id: t.id, partial: fo}; }));
      link.items.forEach(function(t){ Object.assign(t, fo); });
    }
    if (card){
      var tx = {type:'expense', amount: total, category:'compras', categoryLabel: catLabel('compras', 'expense'), date: todayKey(),
        description: desc || 'Compra para ' + person, paymentMethod:'cartao', cardId: card.id, voucherId: null,
        forOther: {person: person, receivableId: saved.id}, createdAt: Date.now()};
      await saveTransactions(expandInstallments(tx, n));
    }
    e.target.reset();
    document.getElementById('recvLink').value = '';
    if (card || link) renderAll(); else { renderReceivables(); renderDashboard(); }
    toast(person + ' foi adicionado(a) em “A receber”' + (n > 1 ? ' em ' + n + 'x' : '') + '.' + (card ? ' A compra entrou na fatura do ' + card.name + '.' : '') +
      (link ? ' Ligado à compra no ' + usedCard.name + ', que deixa de contar como gasto seu.' : ''));
  });

  document.getElementById('debtKind').innerHTML = optionsHtml(DEBT_KINDS, 'banco');
  document.getElementById('recvKind').innerHTML = optionsHtml(RECV_KINDS, 'emprestimo');
  qsa('[data-urgency-options]').forEach(function(sel){ sel.innerHTML = optionsHtml(urgencyOptions(), DEFAULT_URGENCY); });
  // Depois de enviar um formulário, a urgência volta para média.
  ['goalForm', 'debtForm', 'recvForm'].forEach(function(id){
    document.getElementById(id).addEventListener('reset', function(e){ setTimeout(function(){ qsa('[data-urgency-options]', e.target).forEach(function(sel){ sel.value = DEFAULT_URGENCY; }); }, 0); });
  });
  document.addEventListener('change', function(e){
    var sel = e.target.closest && e.target.closest('[data-urgency]');
    if (!sel) return;
    var parts = sel.getAttribute('data-urgency').split(':');
    setUrgency(parts[0], parts.slice(1).join(':'), sel.value);
  });
  ['recvInstall','recvTotal'].forEach(function(id){ document.getElementById(id).addEventListener('input', syncRecvForm); });
  document.getElementById('recvForm').addEventListener('change', syncRecvForm);
  document.getElementById('recvForm').addEventListener('reset', function(){ setTimeout(syncRecvForm, 0); });
}
