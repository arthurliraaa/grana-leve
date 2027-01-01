/*
 * Extrato → Contas fixas: cadastro, vencimentos do mês, lançamento automático no dia (vira
 * gasto sozinho), mudar o valor de um mês, desfazer, mudar o valor "a partir de", encerrar e excluir.
 */
import {payPicker} from './pay-picker.js';
import {Store} from '../data/store.js';
import {BILL_FREQS, billOccurrences, billsMonthSummary, billNext, billAmountFor} from '../domain/bills.js';
import {money, fmtMoney} from '../domain/money.js';
import {todayKey, toDateKey, monthBounds, monthLabelOf, shiftMonthKey, formatDateBr, formatDateFull, validDateStr} from '../domain/dates.js';
import {findById} from '../domain/util.js';
import {invoiceFor, invoiceKeyFor, invoiceDates} from '../domain/cards.js';
import {qs, escapeHtml, icon, optionsHtml, labelOf, toast} from './dom.js';
import {openModal, confirmAction} from './modal.js';
import {countMoney, isFresh, markFresh} from './motion.js';
import {catBadge} from './state.js';

// ctx: {state(), k(), paymentOptions(), applyPayment(tx, pay), catOptions(), catLabel(id), renderAll(), addTx(tx), removeTx(id)}
var ctx = null;
var offset = 0;
function txOf(o){ return o.paid ? findById(ctx.state().transactions, o.paid.txId) : null; }

function bills(){ return ctx.state().bills; }
function paidOk(b, p){ return !!findById(ctx.state().transactions, p.txId); }
// skipped: lançamento desfeito pela pessoa (não volta a ser lançado sozinho).
export function billMonth(key){
  return billOccurrences(bills(), key, todayKey(), paidOk).map(function(o){
    o.skipped = !o.paid && !!((o.b.paid || {})[key] || {}).skipped;
    var t = txOf(o); if (t) o.amount = Number(t.amount);
    return o;
  });
}
// Contas fixas ainda não pagas que pesam em `key`: as de conta/dinheiro, no mês do vencimento; as no cartão, no mês em que vence a fatura onde caem
// (não no dia da conta). Usado pelo simulador e pelos PDFs.
export function billsDueIn(key){
  var out = [];
  [shiftMonthKey(key, -1), key].forEach(function(mk){
    billMonth(mk).forEach(function(o){
      if (o.paid || o.skipped) return;
      var pay = String(o.b.pay || ''), card = pay.indexOf('card:') === 0 ? findById(ctx.state().cards, pay.slice(5)) : null;
      var month = card ? invoiceDates(invoiceKeyFor(o.date, card), card).due.slice(0, 7) : o.date.slice(0, 7);
      if (month === key) out.push(o);
    });
  });
  return out;
}
// Contas fixas no cartão ainda não lançadas que vão cair na fatura `key` daquele cartão.
export function billsOnInvoice(card, key){
  var out = [];
  [key, shiftMonthKey(key, 1)].forEach(function(mk){
    billMonth(mk).forEach(function(o){
      if (o.paid || o.skipped || String(o.b.pay || '') !== 'card:' + card.id) return;
      if (invoiceKeyFor(o.date, card) === key) out.push(o);
    });
  });
  return out;
}
// Conta cadastrada depois do dia: aquele mês não é lançado sozinho (pode já ter sido lançado à mão).
// Data de cadastro da conta fixa no fuso de quem usa (em UTC, uma conta criada às 22h “nascia” amanhã
// e o vencimento de hoje não entrava sozinho).
function createdKey(b){ return b.createdAt ? toDateKey(new Date(b.createdAt)) : ''; }
function beforeSignup(o){ return o.b.createdAt && o.date < createdKey(o.b); }
// Lança sozinho, no dia, cada vencimento que chegou (desde o cadastro da conta). Devolve quantos lançou.
export async function runAutoBills(){
  if (!ctx || !bills().length) return 0;
  var today = todayKey(), cur = monthBounds(0).key, made = 0;
  for (var i = 0; i < bills().length; i++){
    var b = bills()[i];
    var from = b.startMonth;
    if (b.createdAt){ var cm = createdKey(b).slice(0, 7); if (cm > from) from = cm; }
    for (var key = from; key <= cur; key = shiftMonthKey(key, 1)){
      var o = billMonth(key).filter(function(x){ return x.b.id === b.id; })[0];
      if (!o || o.paid || o.skipped || o.date > today || beforeSignup(o)) continue;
      await launch(b, key, o.amount, o.date, b.pay, true);
      made++;
    }
  }
  if (made) toast(made === 1 ? '1 conta fixa foi lançada sozinha no Extrato.' : made + ' contas fixas foram lançadas sozinhas no Extrato.');
  return made;
}
async function launch(b, key, amount, date, pay, auto){
  var tx = {type: 'expense', amount: amount, category: b.category, categoryLabel: ctx.catLabel(b.category), date: date,
    description: b.name + ' (' + monthLabelOf(key) + ')', billId: b.id, billKey: key, createdAt: Date.now()};
  if (auto) tx.autoBill = true;
  ctx.applyPayment(tx, pay);
  var saved = await ctx.addTx(tx);
  if (!auto) markFresh(saved.id);
  var patch = {paid: Object.assign({}, b.paid || {})};
  patch.paid[key] = {txId: saved.id, amount: amount, date: date, auto: !!auto};
  await Store.update(ctx.k(), 'bills', b.id, patch);
  Object.assign(b, patch);
  return saved;
}
// Para o Início: contas do mês atual (e atrasadas do mês anterior) ainda não pagas.
export function pendingBills(){
  var cur = monthBounds(0).key;
  return billMonth(shiftMonthKey(cur, -1)).concat(billMonth(cur)).filter(function(o){ return !o.paid && !o.skipped; });
}

function payLabel(pay){ var o = ctx.paymentOptions().filter(function(x){ return x.id === pay; })[0]; return o ? o.label : 'Dinheiro'; }

// Menu ⋯ de uma conta: tudo o que dá para fazer com ela. o = a conta naquele mês (ou nada, na lista de todas).
function menuHtml(b, o){
  var id = escapeHtml(b.id);
  return '<details class="card-menu"><summary class="btn btn-ghost btn-sm" title="Mais ações">' + icon('more') + '<span class="sr-only">Mais ações de ' + escapeHtml(b.name) + '</span></summary><div class="more-pop">' +
    (o && o.paid ? '<button type="button" data-bill-undo="' + id + '" data-key="' + o.key + '">' + icon('undo') + 'Desfazer lançamento</button>' : '') +
    '<button type="button" data-bill-edit="' + id + '">' + icon('edit') + 'Editar conta fixa</button>' +
    (b.endMonth ? '' : '<button type="button" data-bill-end="' + id + '">' + icon('flag') + 'Encerrar</button>') +
    '<button type="button" class="danger" data-bill-del="' + id + '">' + icon('trash') + 'Excluir</button></div></details>';
}
function occRowHtml(o){
  var c = cardOfPay(o.b.pay), today = todayKey();
  var when = c ? 'compra no cartão ' + formatDateBr(o.date) + ' · fatura de ' + invoiceFor(o.date, c).label : 'dia ' + formatDateBr(o.date);
  var state, cls = '', act = function(label){ return '<button class="btn btn-ghost btn-sm" type="button" data-bill-pay="' + escapeHtml(o.b.id) + '" data-key="' + o.key + '">' + label + '</button>'; }, action;
  if (o.paid){
    state = (o.paid.auto ? 'Lançada sozinha' : 'Lançada') + ' em ' + formatDateBr(o.paid.date); cls = 'good';
    action = '<button class="btn btn-ghost btn-sm" type="button" data-edit-tx="' + escapeHtml(o.paid.txId) + '">Mudar valor</button>';
  }
  else if (o.skipped){ state = 'Não lançada (você desfez)'; action = act('Lançar'); }
  else if (o.date <= today){ state = 'Antes do cadastro: lance se ainda não lançou'; cls = 'warning'; action = act('Lançar'); }
  else { state = 'Lança sozinha em ' + formatDateBr(o.date); action = act('Lançar agora'); }
  return '<div class="list-row bill-row' + (o.paid && isFresh(o.paid.txId) ? ' is-fresh' : '') + '">' + catBadge(o.b.category, 'expense') +
    '<div class="tx-main"><div class="tx-desc">' + escapeHtml(o.b.name) + '</div>' +
      '<div class="tx-meta">' + escapeHtml(when + ' · ' + payLabel(o.b.pay)) + '</div>' +
      '<div class="bill-state ' + cls + '">' + (o.paid ? icon('check') : '') + state + '</div></div>' +
    '<span class="tabular bill-amount">' + fmtMoney(o.amount) + '</span>' +
    '<span class="bill-actions">' + action + menuHtml(o.b, o) + '</span></div>';
}
function billListRowHtml(b, cur){
  var next = billNext(b, cur, shiftMonthKey), ended = !!b.endMonth;
  return '<div class="list-row bill-row">' + catBadge(b.category, 'expense') +
    '<div class="tx-main"><div class="tx-desc">' + escapeHtml(b.name) + '</div>' +
      '<div class="tx-meta">' + escapeHtml(labelOf(BILL_FREQS, String(b.every || 1))) + ' · ' + escapeHtml(ctx.catLabel(b.category)) + ' · ' + (cardOfPay(b.pay) ? 'compra no cartão dia ' : 'dia ') + b.dueDay + ' · ' + escapeHtml(payLabel(b.pay)) + '</div>' +
      '<div class="bill-state">' + (ended ? 'Encerrada em ' + monthLabelOf(b.endMonth) : next ? 'Próxima em ' + formatDateFull(next.date) : 'Sem próximas') + '</div></div>' +
    '<span class="tabular bill-amount">' + fmtMoney(billAmountFor(b, cur)) + '</span>' +
    '<span class="bill-actions">' + menuHtml(b) + '</span></div>';
}

export function renderBills(){
  if (!ctx) return;
  var cur = monthBounds(0).key, key = shiftMonthKey(cur, offset);
  var occ = billMonth(key), sum = billsMonthSummary(occ);
  qs('#billMonthLabel').textContent = monthLabelOf(key);
  qs('#billPrev').disabled = offset <= -12;
  qs('#billNext').disabled = offset >= 12;
  countMoney(qs('#billTotal'), 'bill-total', sum.total);
  countMoney(qs('#billPaid'), 'bill-paid', sum.paid);
  countMoney(qs('#billLeft'), 'bill-left', sum.pending);
  var pct = sum.total > 0 ? Math.round(100 * sum.paid / sum.total) : 0, bar = qs('#billBar');
  bar.hidden = !occ.length;
  bar.firstElementChild.style.width = pct + '%';
  bar.setAttribute('aria-label', pct + '% do valor do mês já foi lançado');
  qs('#billMonth').innerHTML = !bills().length ? '<div class="empty-state">' + icon('repeat') + '<p>Nenhuma conta fixa ainda. Toque em “Nova conta fixa” para cadastrar água, luz, internet, aluguel…</p></div>' :
    !occ.length ? '<p class="empty-state">Nenhuma conta vence neste mês.</p>' : occ.map(occRowHtml).join('');
  var all = qs('#billAllCard'), wasOpen = qs('#billAll') && qs('#billAll').open;
  all.hidden = !bills().length;
  all.innerHTML = bills().length ? '<details class="st-fold" id="billAll"' + (wasOpen ? ' open' : '') + '><summary><span>Todas as contas fixas (' + bills().length + ')</span><small>Editar, encerrar ou excluir</small></summary>' +
    bills().map(function(b){ return billListRowHtml(b, cur); }).join('') + '</details>' : '';
}

export function fillBillForm(){
  qs('#billCat').innerHTML = optionsHtml(ctx.catOptions(), qs('#billCat').value || 'moradia');
  qs('#billPay').innerHTML = optionsHtml(ctx.paymentOptions().filter(function(o){ return o.id !== 'card:none'; }), qs('#billPay').value);
  qs('#billEvery').innerHTML = optionsHtml(BILL_FREQS, qs('#billEvery').value || '1');
  if (!qs('#billStart').value) qs('#billStart').value = monthBounds(0).key;
  syncBillDay();
}
// O dia acompanha a forma de pagamento: Pix/débito/dinheiro = dia do pagamento; cartão = dia da
// compra no cartão, com a fatura em que ela entra (pelo fechamento do cartão escolhido).
function cardOfPay(pay){ return pay && pay.indexOf('card:') === 0 ? findById(ctx.state().cards, pay.slice(5)) : null; }
function syncBillDay(){
  var c = cardOfPay(qs('#billPay').value), day = Number(qs('#billDay').value);
  qs('#billDayLabel').textContent = c ? 'Dia da compra no cartão' : 'Dia do pagamento';
  var hint = '';
  if (c){
    var closing = Number(c.closingDay), due = Number(c.dueDay);
    hint = 'O ' + c.name + ' fecha dia ' + closing + ' e vence dia ' + due + '. ';
    if (day >= 1 && day <= 31) hint += day >= closing ?
      'Compra no dia ' + day + ' (no fechamento ou depois): entra na fatura seguinte, que vence dia ' + due + ' do mês ' + (due > closing ? 'seguinte' : 'depois do seguinte') + '.' :
      'Compra no dia ' + day + ' (antes do fechamento): entra na fatura que fecha no dia ' + closing + ' do mesmo mês e vence dia ' + due + (due > closing ? ' desse mês.' : ' do mês seguinte.');
    else hint += 'Informe o dia em que a cobrança cai no cartão.';
  } else hint = 'Dia em que você paga (Pix, débito ou dinheiro) e o valor sai da conta.';
  qs('#billDayHint').textContent = hint;
}

async function addBill(e){
  e.preventDefault();
  var name = qs('#billName').value.trim(), amount = money(qs('#billAmount').value), day = Number(qs('#billDay').value), start = qs('#billStart').value;
  if (!name || !(amount > 0)){ toast('Informe o nome e o valor da conta.'); return; }
  if (!(day >= 1 && day <= 31) || day % 1){ toast('O dia do vencimento vai de 1 a 31.'); return; }
  if (!/^\d{4}-\d{2}$/.test(start)){ toast('Informe a partir de qual mês a conta vale.'); return; }
  var b = {name: name, category: qs('#billCat').value, amount: amount, every: Number(qs('#billEvery').value) || 1, dueDay: day, startMonth: start,
    pay: qs('#billPay').value, amounts: [], paid: {}, createdAt: Date.now()};
  var saved;
  try { saved = await Store.add(ctx.k(), 'bills', b); }
  catch(err){ toast(err.userMessage || 'Não foi possível salvar. Se acabou de atualizar o app, o banco precisa da migração de contas fixas.'); return; }
  bills().push(saved);
  e.target.reset(); fillBillForm(); ctx.renderAll();
  toast('Conta fixa “' + name + '” adicionada. Ela entra sozinha no Extrato no dia.');
  if (await runAutoBills()) ctx.renderAll();
}

export async function payBill(id, key){
  var b = findById(bills(), id), o = billMonth(key).filter(function(x){ return x.b.id === id; })[0];
  if (!o) return;
  var date = o.date;
  var a = await openModal({
    title: 'Lançar ' + b.name,
    body: '<p>Vencimento de ' + monthLabelOf(key) + ': ' + formatDateFull(o.date) + '.</p>' +
      '<div class="field"><label for="bpAmount">Valor</label><span class="money-input"><span>R$</span><input id="bpAmount" name="amount" type="text" data-money autocomplete="off" inputmode="decimal" value="' + o.amount + '"></span>' +
        '<span class="field-hint">Conta que muda todo mês (luz, água)? Ajuste aqui o valor desta vez.</span></div>' +
      '<label class="check" id="bpKeepField" hidden><input type="checkbox" name="keep"> Usar este valor nos próximos meses também</label>' +
      '<div class="field"><label for="bpDate">Data</label><input id="bpDate" name="date" type="date" min="1900-01-01" max="3000-12-31" value="' + date + '"></div>' +
      '<div class="field"><label for="bpPay">Forma de pagamento</label><select id="bpPay" name="pay">' + optionsHtml(ctx.paymentOptions().filter(function(x){ return x.id !== 'card:none'; }), b.pay) + '</select></div>' +
      '<p class="field-hint">Vira um gasto no “Extrato” (' + escapeHtml(ctx.catLabel(b.category)) + ') e desconta da conta ou entra na fatura do cartão escolhido.</p>',
    submitLabel: 'Lançar',
    onOpen: function(modal){
      payPicker(qs('#bpPay', modal));
      qs('#bpAmount', modal).addEventListener('input', function(e){ qs('#bpKeepField', modal).hidden = money(e.target.value) === o.amount; });
    },
    onSubmit: function(form){
      var v = money(form.amount.value);
      if (!(v > 0)) return {error: 'Informe um valor maior que zero.'};
      if (!validDateStr(form.date.value)) return {error: 'Use uma data entre 1900 e 3000.'};
      return {amount: v, date: form.date.value, pay: form.pay.value, keep: form.keep.checked && v !== o.amount};
    }
  });
  if (!a) return;
  await launch(b, key, a.amount, a.date, a.pay, false);
  if (a.keep){
    var am = (b.amounts || []).filter(function(x){ return x.from !== key; }).concat([{from: key, amount: a.amount}]);
    await Store.update(ctx.k(), 'bills', b.id, {amounts: am});
    b.amounts = am;
  }
  ctx.renderAll();
  toast(b.name + ' lançada: ' + fmtMoney(a.amount) + '.' + (a.keep ? ' O novo valor vale para os próximos meses.' : ''));
}

// Gasto de conta fixa excluído à mão em "Extrato" (A2-06): vale como "Desfazer". O mês fica
// pulado e não é lançado de novo sozinho. Chamar ANTES de tirar os lançamentos (se a gravação falhar no
// meio, o pior caso é o mês pulado com o gasto ainda lá). Devolve os nomes das contas.
// O mês só é pulado se estiver ligado a um destes lançamentos (ou a nenhum que ainda exista fora deles).
function billsToSkip(txs){
  if (!ctx) return [];
  var gone = {}, out = [];
  txs.forEach(function(t){ gone[t.id] = true; });
  txs.forEach(function(t){
    var b = t.billId && t.billKey ? findById(bills(), t.billId) : null;
    if (!b) return;
    var p = (b.paid || {})[t.billKey];
    if (p && p.skipped) return;   // já está pulado
    if (p && p.txId && !gone[p.txId] && findById(ctx.state().transactions, p.txId)) return;   // o mês está ligado a outro lançamento
    if (out.some(function(x){ return x.b.id === b.id && x.key === t.billKey; })) return;
    out.push({b: b, key: t.billKey});
  });
  return out;
}
export async function skipBillsOf(txs){
  var list = billsToSkip(txs), names = [];
  for (var i = 0; i < list.length; i++){
    var b = list[i].b, paid = Object.assign({}, b.paid);
    paid[list[i].key] = {skipped: true, date: todayKey()};
    await Store.update(ctx.k(), 'bills', b.id, {paid: paid});
    b.paid = paid;
    names.push(b.name);
  }
  return names;
}
// Só os nomes das contas fixas que skipBillsOf de fato pularia (para a mensagem antes de excluir).
export function billNamesOf(txs){
  return billsToSkip(txs).map(function(x){ return x.b.name; });
}

async function undoBill(id, key){
  var b = findById(bills(), id), p = (b.paid || {})[key];
  if (!p) return;
  if (!(await confirmAction({title: 'Desfazer lançamento?', danger: false, confirmLabel: 'Desfazer',
    message: 'O gasto de ' + b.name + ' em ' + monthLabelOf(key) + ' sai do “Extrato” e não será lançado de novo sozinho. Dá para lançar depois, se precisar.'}))) return;
  if (findById(ctx.state().transactions, p.txId)) await ctx.removeTx(p.txId);
  var paid = Object.assign({}, b.paid); paid[key] = {skipped: true, date: todayKey()};
  await Store.update(ctx.k(), 'bills', b.id, {paid: paid});
  b.paid = paid;
  ctx.renderAll();
  toast('Lançamento desfeito.');
}

async function editBill(id){
  var b = findById(bills(), id), cur = monthBounds(0).key;
  await openModal({
    title: 'Editar conta fixa',
    body: '<div class="field"><label for="beName">Nome</label><input id="beName" name="name" type="text" maxlength="60" value="' + escapeHtml(b.name) + '"></div>' +
      '<div class="field"><label for="beCat">Categoria</label><select id="beCat" name="cat">' + optionsHtml(ctx.catOptions(), b.category) + '</select></div>' +
      '<div class="field"><label for="beEvery">Frequência</label><select id="beEvery" name="every">' + optionsHtml(BILL_FREQS, String(b.every || 1)) + '</select></div>' +
      '<div class="field"><label for="beDay">Dia do pagamento (ou da compra no cartão)</label><input id="beDay" name="day" type="number" min="1" max="31" value="' + b.dueDay + '"></div>' +
      '<div class="field"><label for="bePay">Forma de pagamento</label><select id="bePay" name="pay">' + optionsHtml(ctx.paymentOptions().filter(function(x){ return x.id !== 'card:none'; }), b.pay) + '</select></div>' +
      '<fieldset class="brand-fieldset"><legend>Mudar o valor</legend>' +
        '<div class="field"><label for="beAmount">Novo valor</label><span class="money-input"><span>R$</span><input id="beAmount" name="amount" type="text" data-money autocomplete="off" inputmode="decimal" value="' + billAmountFor(b, cur) + '"></span></div>' +
        '<div class="field"><label for="beFrom">A partir de</label><input id="beFrom" name="from" type="month" value="' + cur + '"></div>' +
        '<p class="field-hint">Os meses anteriores continuam com o valor antigo.</p></fieldset>',
    submitLabel: 'Salvar',
    onOpen: function(modal){ payPicker(qs('#bePay', modal)); },
    onSubmit: async function(form){
      var name = form.name.value.trim(), day = Number(form.day.value), amount = money(form.amount.value), from = form.from.value;
      if (!name) return {error: 'Dê um nome para a conta.'};
      if (!(day >= 1 && day <= 31) || day % 1) return {error: 'O dia do vencimento vai de 1 a 31.'};
      if (!(amount > 0) || !/^\d{4}-\d{2}$/.test(from)) return {error: 'Informe o valor e o mês a partir do qual ele vale.'};
      var patch = {name: name, category: form.cat.value, every: Number(form.every.value) || 1, dueDay: day, pay: form.pay.value};
      if (amount !== billAmountFor(b, from)) patch.amounts = (b.amounts || []).filter(function(x){ return x.from !== from; }).concat([{from: from, amount: amount}]);
      await Store.update(ctx.k(), 'bills', b.id, patch);
      Object.assign(b, patch);
      ctx.renderAll();
      toast('Conta fixa atualizada.');
      return true;
    }
  });
}

async function endBill(id){
  var b = findById(bills(), id), cur = monthBounds(0).key;
  if (!(await confirmAction({title: 'Encerrar ' + b.name + '?', danger: false, confirmLabel: 'Encerrar',
    message: 'A conta deixa de aparecer a partir do próximo mês (cancelou o serviço, mudou de casa…). Os pagamentos feitos continuam no histórico.'}))) return;
  await Store.update(ctx.k(), 'bills', b.id, {endMonth: cur});
  b.endMonth = cur;
  ctx.renderAll();
  toast(b.name + ' encerrada.');
}

async function deleteBill(id){
  var b = findById(bills(), id);
  if (!(await confirmAction({title: 'Excluir ' + b.name + '?', confirmLabel: 'Excluir',
    message: 'Ela some das contas fixas. Os gastos já lançados pelos pagamentos continuam no “Extrato”. Se só parou de pagar, prefira “Encerrar”.'}))) return;
  await Store.remove(ctx.k(), 'bills', b.id);
  ctx.state().bills = bills().filter(function(x){ return x.id !== b.id; });
  ctx.renderAll();
  toast(b.name + ' excluída.');
}

export function initBills(context){
  ctx = context;
  qs('#billForm').addEventListener('submit', addBill);
  payPicker(qs('#billPay'));
  ['change', 'input'].forEach(function(ev){ qs('#billPay').addEventListener(ev, syncBillDay); qs('#billDay').addEventListener(ev, syncBillDay); });
  qs('#billPrev').addEventListener('click', function(){ offset--; renderBills(); });
  qs('#billNext').addEventListener('click', function(){ offset++; renderBills(); });
  qs('#tab-fixas').addEventListener('click', function(e){
    var el;
    if ((el = e.target.closest('[data-bill-pay]'))) payBill(el.getAttribute('data-bill-pay'), el.getAttribute('data-key'));
    else if ((el = e.target.closest('[data-bill-undo]'))) undoBill(el.getAttribute('data-bill-undo'), el.getAttribute('data-key'));
    else if ((el = e.target.closest('[data-bill-edit]'))) editBill(el.getAttribute('data-bill-edit'));
    else if ((el = e.target.closest('[data-bill-end]'))) endBill(el.getAttribute('data-bill-end'));
    else if ((el = e.target.closest('[data-bill-del]'))) deleteBill(el.getAttribute('data-bill-del'));
  });
}
export function resetBillsView(){ offset = 0; }
