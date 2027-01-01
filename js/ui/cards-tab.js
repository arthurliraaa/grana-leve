/*
 * Cartões e faturas: cartão, fatura do mês, pagamento e relatório por cartão.
 * Parte da interface separada do app.js (veja o comentário no topo do app.js).
 */
import {moreMenu} from './commitments-tab.js';
import {todayKey, formatDateBr, monthLabelOf, shiftMonthKey} from '../domain/dates.js';
import {money, fmtMoney, sumMoney} from '../domain/money.js';
import {findById} from '../domain/util.js';
import * as Cards from '../domain/cards.js';
import {invoiceLeftMine} from '../domain/invoice-split.js';
import {invoiceKeyFor, invoiceDates, invoiceLabel} from '../domain/cards.js';
import {pickerHtml, readPicker, wirePicker} from './brand-picker.js';

import {Store} from '../data/store.js';
import {lookOf, contrastRatio} from '../domain/brands.js';
import {qs, qsa, escapeHtml, optionsHtml, labelOf, icon, inkOn, resolveVar, saveFile, toast} from './dom.js';
import {openModal} from './modal.js';
import {calm, countMoney} from './motion.js';
import {valuesHidden} from './privacy.js';
import {pdfWriter, pdfReady} from './pdf.js';
import {invoicePdfButtonsHtml} from './reports.js';
import {wireTooltips} from './charts.js';
import {myShare, othersShare, whoLabel, purchaseDateOf} from '../domain/transactions.js';
import {payAccountFor, renderBanks} from './accounts-tab.js';
import {monthPayments, nextMonthInvoices, two, txRowHtml} from './home-tab.js';
import {State, accountName, cardUsed, catOptions, expenseCats, installmentGroups, invoiceItems, invoiceStatus, k, totalAccountsBalance} from './state.js';
import {installmentRowHtml} from './tx-edit.js';
import {populatePaymentSelect} from './tx-list.js';

/* ---------- Relatório por cartão ---------- */
// Filtros: período, categoria e de quem é o gasto (tudo, só a minha parte ou só a de outras pessoas:
// pago por alguém que vai devolver ou a parte dos outros numa compra dividida).
var WHO = [{id: 'all', label: 'Tudo (minha parte e outras pessoas)'}, {id: 'mine', label: 'Só a minha parte'}, {id: 'others', label: 'Só de outras pessoas'}];
export async function cardReport(cardId){
  var c = findById(State.cards, cardId);
  var cats = [{id:'all', label:'Todas as categorias'}].concat(catOptions(expenseCats()));
  var periods = [{id:'1', label:'Fatura atual'}, {id:'3', label:'Últimas 3 faturas'}, {id:'6', label:'Últimas 6 faturas'}, {id:'12', label:'Últimas 12 faturas'}, {id:'next', label:'Próximas faturas (parcelas)'}];
  var st = {period:'6', cat:'all', who:'all'};
  function keys(){
    var base = invoiceKeyFor(todayKey(), c), out = [];
    if (st.period === 'next'){ for (var i=1;i<=12;i++) out.push(shiftMonthKey(base, i)); return out; }
    for (var j=Number(st.period)-1;j>=0;j--) out.push(shiftMonthKey(base, -j));
    return out;
  }
  // Na visão “só a minha parte”, uma compra dividida aparece como “Sua parte”, sem nomes de outras pessoas.
  function whoOf(t){ return st.who === 'mine' && t.split ? 'Sua parte (dividida)' : whoLabel(t); }
  function amountOf(t){ return st.who === 'mine' ? myShare(t) : st.who === 'others' ? othersShare(t) : Number(t.amount); }
  function data(){
    var r = Cards.cardReport(keys(), function(key){ return invoiceItems(c, key); }, st);
    if (st.period === 'next') r.rows = r.rows.filter(function(x){ return x.total !== 0; });
    var catRows = expenseCats().map(function(x){ return {label:x.label, color:x.color, value: money(r.byCat[x.id]||0), items: (r.catItems[x.id] || []).slice().sort(function(a, b){ return a.date.localeCompare(b.date); })}; }).filter(function(x){ return x.value > 0; }).sort(function(a,b){ return b.value - a.value; });
    return {rows: r.rows, catRows: catRows, people: r.people, total: r.total, mine: r.mine, others: r.others};
  }
  function pct(v, t){ return t > 0 ? Math.round(100 * v / t) : 0; }
  function render(modal){
    var d = data(), whoTxt = st.who === 'mine' ? ' da sua parte' : st.who === 'others' ? ' de outras pessoas' : '';
    var max = Math.max(1, Math.max.apply(null, d.rows.map(function(r){ return st.who === 'all' ? r.mine + r.others : r.total; }).concat([0])));
    function tipOf(r){
      var lines = [monthLabelOf(r.key)];
      if (st.who === 'all') lines.push('Minha parte: ' + fmtMoney(r.mine) + ' (' + pct(r.mine, r.total) + '%)', 'Outras pessoas: ' + fmtMoney(r.others) + ' (' + pct(r.others, r.total) + '%)');
      lines.push('Total da fatura: ' + fmtMoney(r.total));
      return escapeHtml(lines.join('||'));
    }
    function seg(cls, v, label, r){
      if (!(v > 0)) return '';
      return '<span class="inv-seg ' + cls + '" style="width:' + (100 * v / max).toFixed(2) + '%" tabindex="0" data-tip="' + tipOf(r) + '"></span>';
    }
    qs('#crBody', modal).innerHTML = !d.total ? '<p class="empty-state">Nenhum gasto' + whoTxt + ' neste período' + (st.cat !== 'all' ? ' nessa categoria' : '') + '.</p>' :
      '<div class="inv-total cr-split">' +
        '<div><span class="kpi-lbl">Total no período' + whoTxt + '</span><strong class="tabular">' + fmtMoney(d.total) + '</strong></div>' +
        (st.who !== 'others' ? '<div><span class="kpi-lbl"><i class="inv-key mine" aria-hidden="true"></i>Minha parte</span><strong class="tabular">' + fmtMoney(d.mine) + '</strong>' +
          (st.who === 'all' ? '<span class="kpi-sub">' + pct(d.mine, d.total) + '%</span>' : '') + '</div>' : '') +
        (st.who !== 'mine' ? '<div><span class="kpi-lbl"><i class="inv-key others" aria-hidden="true"></i>Outras pessoas</span><strong class="tabular">' + fmtMoney(d.others) + '</strong>' +
          '<span class="kpi-sub">' + (st.who === 'all' ? pct(d.others, d.total) + '% · ' : '') + 'vão te devolver</span></div>' : '') +
      '</div>' +
      '<h4>Por fatura</h4><div class="report-bars">' + d.rows.map(function(r){
        var track = st.who === 'all' ? '<span class="inv-track cr-track">' + seg('mine', r.mine, 'minha parte', r) + seg('others', r.others, 'outras pessoas', r) + '</span>' :
          '<span class="bar-track"><span style="width:' + (100*Math.max(0, r.total)/max) + '%; background: var(' + (st.who === 'mine' ? '--cat-1' : '--cat-4') + ')"></span></span>';
        return '<div class="report-bar" data-tip="' + tipOf(r) + '"><span>' + monthLabelOf(r.key) + '</span>' + track + '<strong class="tabular">' + fmtMoney(r.total) + '</strong></div>';
      }).join('') + '</div>' +
      (st.who === 'all' ? '<div class="legend"><span class="legend-item"><span class="legend-swatch inv-key mine"></span>Minha parte</span><span class="legend-item"><span class="legend-swatch inv-key others"></span>Outras pessoas</span></div>' : '') +
      (st.who !== 'mine' && d.people.length ? '<h4>Quanto é de cada pessoa</h4><div class="table-scroll"><table class="data-table"><thead><tr><th>Pessoa</th><th>Valor</th><th>%</th></tr></thead><tbody>' +
        d.people.map(function(p){ return '<tr><td>' + escapeHtml(p.person) + '</td><td class="tabular">' + fmtMoney(p.value) + '</td><td class="tabular">' + pct(p.value, d.others) + '%</td></tr>'; }).join('') +
        '</tbody></table></div><p class="tx-meta">Compras pagas por você para a pessoa e a parte dela nas compras divididas. O que já foi devolvido aparece em “Me devem”.</p>' : '') +
      '<h4>Por categoria <small class="tx-meta">toque para ver as compras</small></h4><div class="cat-details">' + d.catRows.map(function(x){
        return '<details class="cat-detail"><summary><span class="legend-swatch" style="display:inline-block;margin-right:6px;background:' + resolveVar(x.color) + '"></span><span class="cd-name">' + escapeHtml(x.label) +
          '</span><span class="tabular cd-val">' + fmtMoney(x.value) + '</span><span class="tabular cd-pct">' + pct(x.value, d.total) + '%</span></summary>' +
          '<div class="table-scroll"><table class="data-table"><thead><tr><th>Data</th><th>Compra</th><th>De quem</th><th>Valor</th></tr></thead><tbody>' + x.items.map(function(t){
            var who = whoOf(t);
            return '<tr><td>' + formatDateBr(purchaseDateOf(t)) + '</td><td>' + escapeHtml(t.description || '-') + (t.installment ? ' <small class="tx-meta">' + t.installment.n + '/' + t.installment.total + '</small>' : '') +
              '</td><td><span class="who-tag ' + (who === 'Seu' || who === 'Sua parte (dividida)' ? 'mine' : 'others') + '">' + escapeHtml(who) + '</span></td><td class="tabular">' + fmtMoney(amountOf(t)) + '</td></tr>';
          }).join('') + '</tbody></table></div></details>';
      }).join('') + '</div>';
    wireTooltips(qs('#crBody', modal), '.inv-seg, .report-bar');
  }
  async function pdf(){
    if (!(await pdfReady())) return;
    var d = data();
    var w = pdfWriter('Relatório do cartão ' + c.name, labelOf(periods, st.period) + '  ·  ' + labelOf(cats, st.cat) + '  ·  ' + labelOf(WHO, st.who));
    w.section('Por fatura');
    if (st.who === 'all'){
      var cw = [150, 110, 110, 100];
      w.header(['Fatura', 'Minha parte', 'Outras pessoas', 'Total'], cw);
      d.rows.forEach(function(r){ w.row([invoiceLabel(r.key, c), fmtMoney(r.mine), fmtMoney(r.others), fmtMoney(r.total)], cw); });
      w.row(['Total', fmtMoney(d.mine), fmtMoney(d.others), fmtMoney(d.total)], cw, {bold:true});
    } else {
      w.header(['Fatura', 'Total'], [220, 140]);
      d.rows.forEach(function(r){ w.row([invoiceLabel(r.key, c), fmtMoney(r.total)], [220, 140]); });
      w.row(['Total', fmtMoney(d.total)], [220, 140], {bold:true});
    }
    w.space(12);
    if (st.who !== 'mine' && d.people.length){
      w.section('Quanto é de cada pessoa'); w.header(['Pessoa', 'Valor', '%'], [220, 140, 80]);
      d.people.forEach(function(p){ w.row([p.person, fmtMoney(p.value), pct(p.value, d.others) + '%'], [220, 140, 80]); });
      w.space(12);
    }
    w.section('Por categoria');
    if (!d.catRows.length) w.text('Nenhuma compra no período.');
    else { w.header(['Categoria', 'Valor', '%'], [220, 140, 80]); d.catRows.forEach(function(x){ w.row([x.label, fmtMoney(x.value), pct(x.value, d.total) + '%'], [220, 140, 80]); }); }
    // Detalhe: cada compra da categoria, dizendo de quem é (seu, de uma pessoa ou dividida).
    if (d.catRows.length){
      w.space(12); w.section('Detalhe das compras');
      var DC = [62, 190, 150, 92];
      d.catRows.forEach(function(x){
        w.band(x.label + '  ·  ' + fmtMoney(x.value));
        w.header(['Data', 'Compra', 'De quem', 'Valor'], DC);
        x.items.forEach(function(t){ w.row([formatDateBr(purchaseDateOf(t)), (t.description || '-') + (t.installment ? ' ' + t.installment.n + '/' + t.installment.total : ''), whoOf(t), fmtMoney(amountOf(t))], DC); });
        w.space(8);
      });
    }
    w.footer();
    saveFile('grana-leve-relatorio-' + c.name.toLowerCase().replace(/[^a-z0-9]+/g,'-') + '.pdf', w.doc.output('blob'), 'application/pdf').then(function(){ toast('Relatório baixado.'); });
  }
  await openModal({
    title: 'Relatório · ' + c.name, wide: true, submitLabel: null, cancelLabel: 'Fechar',
    body: '<div class="report-filters cr-filters">' +
        '<div class="field"><label for="crPeriod">Período</label><select id="crPeriod">' + optionsHtml(periods, st.period) + '</select></div>' +
        '<div class="field"><label for="crCat">Categoria</label><select id="crCat">' + optionsHtml(cats, st.cat) + '</select></div>' +
        '<div class="field"><label for="crWho">De quem</label><select id="crWho">' + optionsHtml(WHO, st.who) + '</select></div>' +
      '</div><div id="crBody" class="stack"></div>' +
      '<div class="pdf-actions"><button type="button" class="btn btn-ghost btn-sm" data-cr-pdf>Baixar em PDF</button></div>',
    onOpen: function(modal){
      render(modal);
      modal.addEventListener('change', function(){ st.period = qs('#crPeriod', modal).value; st.cat = qs('#crCat', modal).value; st.who = qs('#crWho', modal).value; render(modal); });
      qs('[data-cr-pdf]', modal).addEventListener('click', pdf);
    }
  });
}

/* ---------- A arte do cartão ---------- */
// Fundo na cor do banco e tinta por cima com contraste AA para qualquer cor: nas cores do meio do caminho, em que nem o branco
// nem o preto alcançam 4,5, o fundo escurece (ou clareia) só o necessário.
export function cardPaint(c){
  var bg = lookOf(c).color || '#0a5044', ink = inkOn(bg), to = ink === '#ffffff' ? 0 : 255;
  for (var i = 0; i < 20 && contrastRatio(bg, ink) < 4.8; i++) bg = '#' + [1, 3, 5].map(function(n){
    var v = parseInt(bg.slice(n, n + 2), 16);
    return ('0' + Math.round(v + (to - v) * .06).toString(16)).slice(-2);
  }).join('');
  return {bg: bg, ink: ink};
}
// Fatura anterior à atual que já fechou e ainda não foi paga: {key, left, status} ou null.
export function unpaidBefore(c){
  var key = shiftMonthKey(invoiceKeyFor(todayKey(), c), -1), status = invoiceStatus(c, key);
  var left = status === 'paga' ? 0 : Cards.invoiceLeft(State.transactions, c, key);
  return left > 0.004 ? {key: key, left: left, status: status} : null;
}
function monthName(key, c){ return invoiceLabel(key, c).split(' ')[0]; }
// O desenho do cartão: nome, fatura atual, vencimento e quanto do limite está usado. O estilo está em css/accounts.css (.card-art)
// e serve em qualquer tela. opts: {tag: 'div' (padrão), 'button' ou 'a', attrs: 'data-x="1" aria-pressed="true"', cls: 'classe extra',
// from: % de onde a barra parte (padrão 0)}.
export function cardArtHtml(c, opts){
  var o = opts || {}, tag = o.tag || 'div', paint = cardPaint(c), key = invoiceKeyFor(todayKey(), c), status = invoiceStatus(c, key);
  var value = fmtMoney(status === 'paga' ? Cards.invoiceTotal(State.transactions, c, key) : Cards.invoiceLeft(State.transactions, c, key));
  var limit = Number(c.limit) || 0, pct = limit > 0 ? Math.round(100 * Math.min(1, Math.max(0, cardUsed(c) / limit))) : 0;
  var month = monthName(key, c), before = unpaidBefore(c), due = formatDateBr(invoiceDates(key, c).due).slice(0, 5);
  return '<' + tag + (tag === 'button' ? ' type="button"' : '') + ' class="card-art' + (o.cls ? ' ' + o.cls : '') + '" style="--card:' + paint.bg + ';--ink:' + paint.ink + '"' + (o.attrs ? ' ' + o.attrs : '') + '>' +
    '<span class="ca-top"><b class="ca-name">' + escapeHtml(c.name) + '</b><span class="ca-mini tabular" aria-hidden="true">' + value + '</span>' +
      '<svg class="ca-wave" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5a5 5 0 0 1 0 5M10 7a9 9 0 0 1 0 10M14 4.5a13 13 0 0 1 0 15"/></svg></span>' +
    '<span class="ca-main"><span class="ca-lbl">Fatura de ' + month + (status === 'paga' ? ', paga' : status === 'fechada' ? ', fechada' : '') + '</span><strong class="tabular">' + value + '</strong></span>' +
    '<span class="ca-foot tabular"><span>' + (before ? 'Falta pagar ' + monthName(before.key, c) : (status === 'vencida' ? 'Venceu ' : 'Vence ') + due) + '</span>' +
      '<span>' + (limit > 0 ? pct + '% do limite' : 'Sem limite informado') + '</span></span>' +
    (limit > 0 ? '<span class="ca-bar" aria-hidden="true"><i style="--from:' + (o.from || 0) + '%;width:' + pct + '%"></i></span>' : '') + '</' + tag + '>';
}

/* ---------- Cartões e faturas ---------- */

export var INVOICE_PILL = {aberta:'good', fechada:'warning', vencida:'critical', paga:'good'};
// No cartão: quanto do que falta é meu (só quando há parte de outras pessoas na fatura).
function mineLineHtml(card, key, status, left){
  if (status === 'paga' || !(left > 0)) return '';
  var others = Cards.invoiceItems(State.transactions, card, key).some(function(t){ return othersShare(t) > 0; });
  if (!others) return '';
  return '<span class="kpi-sub cc-mine tabular">Do que falta, seu: <strong>' + fmtMoney(invoiceLeftMine(State.transactions, card, key)) + '</strong></span>';
}

// Resumo de "Contas e cartões": dinheiro nas contas, faturas que se pagam neste mês e quanto sobra.
// "Faturas a pagar" é o total das faturas (inclusive a parte de outras pessoas); embaixo, quanto é seu.
// Quadro “Mês que vem”: faturas que já vencem lá, contas fixas previstas (observação) e como o mês ficaria.
function nextMonthHtml(next, cash, after, afterMine){
  function neg(v){ return '<strong class="tabular ' + (v < 0 ? 'neg-text' : 'pos-text') + '">' + fmtMoney(v) + '</strong>'; }
  function line(label, value, note, cls){ return '<div class="ws-next-line' + (cls ? ' ' + cls : '') + '"><span>' + label + (note ? '<small class="tx-meta">' + note + '</small>' : '') + '</span><span class="ws-next-val">' + value + '</span></div>'; }
  function plain(v){ return '<strong class="tabular">' + fmtMoney(v) + '</strong>'; }
  var hasMine = next.mine < next.total - 0.004 || Math.abs(after - afterMine) >= 0.005;
  var out = money(next.total + next.fixedTotal), outMine = money(next.total - next.owed + next.fixedTotal);
  function both(a, b){ return neg(a) + (hasMine ? '<small class="tx-meta">ou ' + neg(b) + ' se te devolverem</small>' : ''); }
  var lines = (next.total > 0 ? line('Faturas dos cartões: ', plain(next.total) + (next.mine < next.total - 0.004 ? '<small class="tx-meta">dos quais ' + plain(next.mine) + ' são seus</small>' : '')) : '') +
    (next.fixedTotal > 0 ? line('Contas fixas previstas: ', plain(next.fixedTotal), next.fixed.slice(0, 4).map(function(o){ return escapeHtml(o.name) + ' ' + fmtMoney(o.amount); }).join(', ') + (next.fixed.length > 4 ? ' e mais ' + (next.fixed.length - 4) : '') + '; ainda não lançadas') : '') +
    (next.incomeTotal > 0 ? line('Ganhos previstos: ', plain(next.incomeTotal)) : '');
  if (cash !== null){
    lines += line('Como ficaria, pagando faturas e contas fixas', both(money(after - out), money(afterMine - outMine)), fmtMoney(out) + ' a menos do que sobra hoje', 'ws-next-total');
    if (next.incomeTotal > 0) lines += line('E com os ganhos previstos', both(money(after - out + next.incomeTotal), money(afterMine - outMine + next.incomeTotal)));
  }
  return '<details class="ws-next card"><summary><span class="ws-next-title">Mês que vem <span class="tx-meta">' + monthLabelOf(next.key) + '</span></span>' +
    '<span class="ws-next-sum">' + (cash !== null ? '<span class="tx-meta">ficaria com</span> ' + neg(money(after - out + next.incomeTotal)) : '<span class="tx-meta">a pagar</span> ' + plain(out)) + '</span>' + icon('chevron-right') + '</summary>' + lines + '</details>';
}
export function renderWalletSummary(){
  var el = document.getElementById('walletSummary');
  var pdfEnd = document.getElementById('cardsPdf');
  pdfEnd.innerHTML = State.cards.length ? invoicePdfButtonsHtml() : '';
  if (!State.accounts.length && !State.cards.length){ el.innerHTML = ''; return; }
  var open = !!el.querySelector('.ws-next[open]');
  var mp = monthPayments(), next = nextMonthInvoices();
  var cash = State.accounts.length ? totalAccountsBalance() : null;
  function box(label, value, sub, cls, id){ return '<div class="ws-box"><span class="tile-lbl">' + label + '</span><strong class="tabular ' + (cls || '') + '"' + (id ? ' data-count="' + id + '"' : '') + '>' + fmtMoney(value) + '</strong>' + (sub ? '<span class="tile-sub">' + sub + '</span>' : '') + '</div>'; }
  // Três partes que se leem como uma conta: o que há nas contas − o que falta nas faturas do mês = o que sobra.
  var rest = mp.invoices, after = cash === null ? 0 : money(cash - rest), afterMine = cash === null ? 0 : money(cash - rest + mp.invoicesOwed), showCards = State.cards.length > 0;
  var withLimit = State.cards.filter(function(c){ return Number(c.limit) > 0; });
  var limit = sumMoney(withLimit, function(c){ return c.limit; }), free = sumMoney(withLimit, freeLimit);
  el.innerHTML = '<div class="ws-hero"><div class="ws-eq">' +
    (cash !== null ? box('Nas contas', cash, State.accounts.length + (State.accounts.length > 1 ? ' contas' : ' conta'), cash < 0 ? 'neg-text' : '', 'cash') : '') +
    (showCards ? (cash !== null ? '<span class="ws-op" aria-hidden="true">−</span>' : '') + box('Faturas a pagar', rest, rest > 0 ? 'Desse total, seu: ' + fmtMoney(mp.invoicesMine) : 'nenhuma fatura a pagar neste mês', '', 'rest') : '') +
    (cash !== null && showCards ? '<span class="ws-op" aria-hidden="true">=</span>' + (Math.abs(after - afterMine) < 0.005 ? box('Sobra depois de pagar', after, '', after < 0 ? 'neg-text' : '', 'after') :
      '<div class="ws-box"><span class="tile-lbl">Sobra depois de pagar <button type="button" class="info-i" data-explain="devolver" aria-label="O que significam os dois valores?">i</button></span><span class="tile-sub">' +
      two('Se ninguém devolver', after, after < 0 ? 'neg-text' : 'pos-text', true) + two('Se te devolverem', afterMine, afterMine < 0 ? 'neg-text' : 'pos-text', true) + '</span></div>') : '') +
    '</div>' +
    (withLimit.length ? '<p class="ws-limit">Limite livre nos cartões: <strong class="tabular">' + fmtMoney(free) + '</strong> de <span class="tabular">' + fmtMoney(limit) + '</span></p>' : '') + '</div>' +
    (showCards && (next.total > 0 || next.fixedTotal > 0) ? nextMonthHtml(next, cash, after, afterMine) : '') +
    (showCards ? '<details class="ws-how"><summary><span class="info-i" aria-hidden="true">i</span> Como ler esses valores</summary><p class="ws-note">“Faturas a pagar” é o que ainda falta das faturas que vencem neste mês (o que você já pagou ou adiantou não entra), com tudo o que está nelas, inclusive a parte de outras pessoas. O que você paga abate primeiro a sua parte; “se te devolverem” soma a parte das outras pessoas que ainda não entrou numa conta.</p></details>' : '');
  if (open && el.querySelector('.ws-next')) el.querySelector('.ws-next').open = true;
  var vals = {cash: cash, rest: rest, after: after};
  el.querySelectorAll('[data-count]').forEach(function(x){ var id = x.getAttribute('data-count'); countMoney(x, 'wallet-' + id, vals[id]); });
}
export function freeLimit(c){ return Math.max(0, money((Number(c.limit) || 0) - cardUsed(c))); }
// Os cartões ficam abaixo dos bancos, na mesma lista (renderBanks, em accounts-tab.js).
export function renderCards(){
  renderWalletSummary();
  renderBanks();
}
// Um cartão: limite disponível, fatura do mês (com navegação), compras, parceladas e ações.
// Situação da fatura em palavras simples (a pílula mostra só a palavra: aberta, fechada, vencida, paga).
var STATUS_TEXT = {aberta: 'Ainda recebe compras', fechada: 'Fechou, aguardando pagamento', vencida: 'Venceu: pague o quanto antes', paga: 'Fatura paga'};
function daysUntil(date){ return Math.round((Date.parse(date) - Date.parse(todayKey())) / 86400000); }
function dueNote(date, status){
  if (status === 'paga') return 'já paga';
  var d = daysUntil(date);
  return d < 0 ? 'venceu há ' + (-d) + (d === -1 ? ' dia' : ' dias') : d === 0 ? 'vence hoje' : d === 1 ? 'vence amanhã' : 'em ' + d + ' dias';
}
/* Mesa dos cartões: todos à vista (um embaixo do outro no computador, lado a lado no celular) e, ao lado, a fatura do escolhido.
 * Trocar: tocar num cartão, setas do topo, setas do teclado ou, no celular, arrastar. As faturas de todos já vêm desenhadas
 * (as dos outros ficam com hidden), então a troca é na hora e a pilha se move sem redesenhar a tela. */
var picked = '';
export function pickedCard(list){ return findById(list, picked) || list[0]; }
export function cardDeskHtml(list, fromOf){
  if (!list.length) return '';
  var sel = pickedCard(list), many = list.length > 1, at = list.indexOf(sel);
  return '<section class="card-desk" id="cardDesk" aria-label="Cartões de crédito">' +
    '<div class="card-head"><h3>' + (many ? 'Cartões de crédito' : 'Cartão de crédito') + '</h3>' +
      (many ? '<div class="deck-nav"><button type="button" class="icon-btn" data-card-step="-1" aria-label="Cartão anterior">' + icon('chevron-left') + '</button>' +
        '<span class="tabular" id="deckPos" aria-live="polite">' + deckPos(at, list.length) + '</span>' +
        '<button type="button" class="icon-btn" data-card-step="1" aria-label="Próximo cartão">' + icon('chevron-right') + '</button></div>' : '') + '</div>' +
    '<div class="card-deck' + (many ? '' : ' is-single') + '"' + (many ? ' role="tablist" aria-label="Escolha o cartão"' : '') + '>' + list.map(function(c){
      var on = c === sel;
      return cardArtHtml(c, many ? {tag: 'button', from: fromOf(c), cls: on ? 'is-on' : '', attrs: 'role="tab" id="art-' + escapeHtml(c.id) + '" data-card-pick="' + escapeHtml(c.id) + '" aria-controls="cc-' + escapeHtml(c.id) + '" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '"'} : {from: fromOf(c), cls: 'is-on'});
    }).join('') + '</div>' +
    '<div class="card-panels">' + list.map(function(c){ return cardHtml(c, c !== sel, many, fromOf(c)); }).join('') + '</div></section>';
}
function deckPos(i, n){ return (i + 1) + ' de ' + n; }
// Põe o cartão escolhido no meio da fila (celular); no computador a pilha não rola.
export function centerDeck(smooth){
  var deck = document.querySelector('.card-deck'), on = deck && deck.querySelector('.is-on');
  if (!on || deck.scrollWidth <= deck.clientWidth + 1) return;
  deck.scrollTo({left: on.offsetLeft - (deck.clientWidth - on.offsetWidth) / 2, behavior: smooth && !calm() ? 'smooth' : 'instant'});
}
// Escolhe o cartão. Com a tela já desenhada, só troca as classes: o movimento fica por conta do CSS.
export function pickCard(id, opts){
  var o = opts || {}, arts = qsa('#cardDesk [data-card-pick]'), was = arts.findIndex(function(a){ return a.classList.contains('is-on'); });
  picked = id;
  var now = arts.findIndex(function(a){ return a.getAttribute('data-card-pick') === id; });
  if (now < 0 || now === was) return;
  arts.forEach(function(a, i){ a.classList.toggle('is-on', i === now); a.setAttribute('aria-selected', String(i === now)); a.tabIndex = i === now ? 0 : -1; });
  qsa('#cardDesk .credit-card').forEach(function(p){
    var on = p.id === 'cc-' + id;
    p.hidden = !on; p.classList.toggle('from-right', on && now > was); p.classList.toggle('from-left', on && now < was);
  });
  qs('#deckPos').textContent = deckPos(now, arts.length);
  if (!o.still) centerDeck(true);
  if (o.focus) arts[now].focus({preventScroll: true});
}
export function stepCard(dir, focus){
  var arts = qsa('#cardDesk [data-card-pick]'), at = arts.findIndex(function(a){ return a.classList.contains('is-on'); });
  if (arts.length) pickCard(arts[(at + dir + arts.length) % arts.length].getAttribute('data-card-pick'), {focus: focus});
}
// Fatura que o botão "Pagar fatura" do banco abre: a que já fechou e não foi paga; senão, a atual. Devolve a chave ou ''.
export function payKeyOf(c){
  var before = unpaidBefore(c), key = invoiceKeyFor(todayKey(), c);
  if (before) return before.key;
  return invoiceStatus(c, key) !== 'paga' && Cards.invoiceLeft(State.transactions, c, key) > 0.004 ? key : '';
}
// Sete faturas em volta da que está aberta na tela (cinco no celular): a altura é o total; a parte clara é de outras pessoas.
function monthBarsHtml(c, key){
  var off = State.invoiceOffsets[c.id] || 0, hide = valuesHidden();
  var list = [-3, -2, -1, 0, 1, 2, 3].map(function(d){
    var m = shiftMonthKey(key, d), total = Math.max(0, Cards.invoiceTotal(State.transactions, c, m));
    return {d: d, key: m, total: total, others: Math.min(total, Math.max(0, sumMoney(invoiceItems(c, m), othersShare)))};
  });
  var max = Math.max.apply(null, list.map(function(x){ return x.total; }));
  if (!(max > 0)) return '';
  return '<div class="inv-months" role="group" aria-label="Escolha o mês da fatura">' + list.map(function(x){
    var name = invoiceLabel(x.key, c);
    return '<button type="button" data-inv-go="' + escapeHtml(c.id) + '" data-off="' + (off + x.d) + '" aria-pressed="' + (x.d === 0) + '" aria-label="Fatura de ' + name + (hide ? '' : ': ' + fmtMoney(x.total) + (x.others > 0 ? ', ' + fmtMoney(x.others) + ' de outras pessoas' : '')) + '">' +
      '<span class="im-bar"><i style="height:' + Math.round(100 * x.total / max) + '%">' + (x.others > 0 ? '<u style="height:' + Math.round(100 * x.others / x.total) + '%"></u>' : '') + '</i></span>' +
      '<b>' + name.slice(0, 3) + '</b><small class="tabular">' + (hide ? '•••' : Math.round(x.total).toLocaleString('pt-BR')) + '</small></button>';
  }).join('') + '</div>';
}
// A fatura de um cartão. O que importa para pagar vem primeiro e grande: quanto falta e quando vence. O total, o que já foi
// pago e o limite ficam menores; listas recolhidas; ações raras no menu ⋯.
export function cardHtml(c, hidden, many, from){
  var key = shiftMonthKey(invoiceKeyFor(todayKey(), c), State.invoiceOffsets[c.id] || 0);
  var items = invoiceItems(c, key), carries = Cards.carryIns(c, key);
  var total = Cards.invoiceTotal(State.transactions, c, key);
  var dates = invoiceDates(key, c);
  var partial = Cards.partialPayment(c, key);
  var status = invoiceStatus(c, key);
  var used = cardUsed(c), limit = Number(c.limit) || 0;
  var pct = limit > 0 ? Math.min(1, used / limit) : 0;
  var paidWith = (c.invoicePayments || {})[key];
  var payAcc = State.accounts.length ? accountName(payAccountFor(c)) : '';
  var gs = installmentGroups().filter(function(g){ return g.cardId === c.id && g.future.length; });
  var advs = Cards.invoiceAdvances(c, key), advanced = Cards.invoiceAdvanced(c, key);
  var left = status === 'paga' ? 0 : Cards.invoiceLeft(State.transactions, c, key);
  var situation = partial ? partialText(c, key, partial) : paidWith && paidWith.accountId ? 'Paga com ' + escapeHtml(accountName(paidWith.accountId)) : STATUS_TEXT[status];
  var before = State.invoiceOffsets[c.id] ? null : unpaidBefore(c);
  return '<div class="card bank-sec credit-card" id="cc-' + escapeHtml(c.id) + '"' + (many ? ' role="tabpanel" aria-labelledby="art-' + escapeHtml(c.id) + '"' : ' role="group" aria-label="Cartão de crédito ' + escapeHtml(c.name) + '"') + (hidden ? ' hidden' : '') + '>' +
    '<div class="sec-head"><span class="sec-title"><strong class="cc-name">' + escapeHtml(c.name) + '</strong><span class="tx-meta">Cartão de crédito · fecha dia ' + c.closingDay + ' · vence dia ' + c.dueDay +
      (payAcc ? ' · paga com ' + escapeHtml(payAcc) : '') + '</span></span>' +
      moreMenu(['<button type="button" data-inv-pdf="' + c.id + '" data-key="' + key + '">' + icon('book') + 'Fatura em PDF</button>',
        '<button type="button" data-card-report="' + c.id + '">' + icon('pie') + 'Relatório do cartão</button>',
        '<button type="button" data-card-edit="' + c.id + '">' + icon('edit') + 'Editar cartão</button>',
        '<button type="button" class="danger" data-card-del="' + c.id + '">' + icon('trash') + 'Excluir cartão</button>']) + '</div>' +
    '<div class="cc-grid">' +
      '<div class="cc-invoice">' +
        '<div class="inv-nav">' +
          '<button type="button" data-inv-shift="' + c.id + '" data-dir="-1" aria-label="Fatura anterior">' + icon('chevron-left') + '</button>' +
          '<span>Fatura de ' + invoiceLabel(key, c) + '</span>' +
          '<button type="button" data-inv-shift="' + c.id + '" data-dir="1" aria-label="Próxima fatura">' + icon('chevron-right') + '</button>' +
          '<span class="status-pill ' + (partial ? 'warning' : advanced > 0 && status !== 'paga' ? 'warning' : INVOICE_PILL[status]) + '">' + (partial ? 'paga em parte' : advanced > 0 && status !== 'paga' ? 'parte paga' : status) + '</span></div>' +
        (before ? '<button type="button" class="inv-before' + (before.status === 'vencida' ? ' is-late' : '') + '" data-inv-shift="' + c.id + '" data-dir="-1">' + icon('alert') + '<span>A fatura de ' + monthName(before.key, c) + (before.status === 'vencida' ? ' venceu' : ' já fechou') + ' e faltam <strong class="tabular">' + fmtMoney(before.left) + '</strong></span>' + icon('chevron-right') + '</button>' : '') +
        monthBarsHtml(c, key) +
        '<div class="cc-pay"><div class="cc-due"><span class="kpi-lbl">' + (status === 'paga' ? 'Fatura paga' : 'Falta pagar') + '</span>' +
        '<strong class="invoice-total tabular cc-left' + (status === 'vencida' ? ' neg-text' : '') + '" data-left="' + escapeHtml(c.id) + '">' + fmtMoney(status === 'paga' ? total : left) + '</strong>' +
        '<span class="cc-facts tabular">' + (status !== 'paga' && advanced > 0 ? 'Total ' + fmtMoney(total) + ' · já pago ' + fmtMoney(advanced) + ' · ' : status !== 'paga' ? 'Total ' + fmtMoney(total) + ' · ' : '') +
          (status === 'aberta' ? 'fecha ' + formatDateBr(dates.closing) + ' · ' : '') + 'vence ' + formatDateBr(dates.due) +
          ' <span class="' + (status === 'vencida' ? 'neg-text' : '') + '">(' + dueNote(dates.due, status) + ')</span></span>' +
        mineLineHtml(c, key, status, left) +
        '<span class="kpi-sub">' + situation + '</span></div>' +
        '<div class="cc-actions">' + (total > 0 ? '<button class="btn ' + (status === 'paga' ? 'btn-ghost' : 'btn-primary') + ' btn-sm" type="button" data-inv-paid="' + c.id + '" data-key="' + key + '">' +
          (status === 'paga' ? (partial ? 'Desfazer pagamento' : 'Desmarcar paga') : advanced > 0 ? 'Pagar o que falta' : 'Pagar fatura') + '</button>' : '') +
        '<button class="btn btn-ghost btn-sm" type="button" data-inv-check="' + c.id + '" data-key="' + key + '" title="Compare com a fatura do banco e ache o que faltou anotar">' + icon('done') + 'Conferir fatura</button></div></div>' +
      '</div>' +
      '<div class="avail cc-limit">' + (limit > 0 ? '<span class="lim-line"><span><span class="lim-lbl">Limite disponível</span> <strong class="tabular">' + fmtMoney(Math.max(0, limit - used)) + '</strong></span>' +
          '<span class="kpi-sub tabular">de ' + fmtMoney(limit) + ' · usado ' + Math.round(pct * 100) + '%</span></span>' +
        '<div class="progress" role="img" aria-label="Limite usado: ' + Math.round(pct * 100) + '%"><span style="--from:' + (from || 0) + '%;width:' + (pct*100) + '%; background:' + (pct >= 0.9 ? 'var(--critical)' : pct >= 0.7 ? 'var(--warning)' : 'var(--brand)') + '"></span></div>' :
        '<span class="lim-line"><span class="kpi-sub">Limite não informado' + (used > 0 ? ' · em uso: <strong class="tabular">' + fmtMoney(used) + '</strong>' : '') + '</span><button type="button" class="linklike" data-card-limit="' + escapeHtml(c.id) + '">Informar limite</button></span>') + '</div>' +
    '</div>' +
    '<div class="sec-foot">' +
      (carries.length ? '<div class="carry-list">' + carries.map(function(x){ return carryRowHtml(c, x); }).join('') + '</div>' : '') +
      (advs.length ? '<details class="budget-details pay-log" data-pop><summary>Pagamentos adiantados (' + advs.length + ')</summary>' + advs.map(function(x){
          return '<div class="list-row"><div class="tx-main"><div class="tx-desc tabular">' + fmtMoney(x.amount) + '</div><div class="tx-meta">' + formatDateBr(x.date) + ' · ' + (x.accountId ? escapeHtml(accountName(x.accountId)) : 'sem conta') + '</div></div>' +
            (status === 'paga' ? '' : '<button class="btn btn-ghost btn-sm" type="button" data-invadv-undo="' + c.id + ':' + key + ':' + escapeHtml(x.id) + '">Desfazer</button>') + '</div>';
        }).join('') + '</details>' : '') +
      (items.length ? '<details class="budget-details" data-pop><summary>Compras desta fatura (' + items.length + ')</summary>' +
        '<p class="tx-meta same-tx-note">São as mesmas compras do “Extrato”, agrupadas pela fatura em que entraram: não somam de novo.</p>' +
        items.map(txRowHtml).join('') + '</details>' : carries.length ? '' : '<span class="tx-meta">Nenhuma compra nesta fatura.</span>') +
      (gs.length ? '<details class="budget-details" data-pop><summary>Compras parceladas (' + gs.length + ')</summary><div class="debt-grid" style="margin-top:8px">' + gs.map(function(g){ return installmentRowHtml(g, false); }).join('') + '</div></details>' : '') +
    '</div></div>';
}

// Fatura paga em parte: quanto foi pago e para onde foi o resto.
function partialText(c, key, p){
  var next = invoiceLabel(shiftMonthKey(key, 1), c);
  return 'Pagou ' + fmtMoney(p.amount) + (p.accountId ? ' com ' + escapeHtml(accountName(p.accountId)) : '') + ' · ' +
    (p.mode === 'parcelado' ? 'resto em ' + p.n + 'x de ' + fmtMoney(p.parcel) + ' desde ' + next : 'faltou ' + fmtMoney(p.rest) + ', foi para ' + next);
}
// Saldo que veio de uma fatura anterior (não é compra nova: só a parte do principal; os juros aparecem
// como compra "Juros do ...").
export function carryRowHtml(c, x){
  var from = invoiceLabel(x.from, c);
  return '<div class="carry-row"><span>' + icon('swap') + (x.mode === 'parcelado' ? 'Parcelamento da fatura de ' + from + ' (' + x.i + '/' + x.n + ')' : 'Saldo em aberto da fatura de ' + from) +
    '<span class="tx-meta"> · sem os juros</span></span><strong class="tabular">' + fmtMoney(x.amount) + '</strong></div>';
}

export function cardFormBody(c){
  c = c || {};
  return '<div class="field"><label for="ecName">Nome do cartão</label><input id="ecName" name="name" type="text" maxlength="40" value="' + escapeHtml(c.name||'') + '"></div>' +
    '<div class="field"><label for="ecLimit">Limite</label><span class="money-input"><span>R$</span><input id="ecLimit" name="limit" type="text" data-money autocomplete="off" inputmode="decimal" value="' + (c.limit||'') + '"></span></div>' +
    '<div class="field"><label for="ecClosing">Dia do fechamento</label><input id="ecClosing" name="closing" type="number" min="1" max="31" value="' + (c.closingDay||'') + '"></div>' +
    '<div class="field"><label for="ecDue">Dia do vencimento</label><input id="ecDue" name="due" type="number" min="1" max="31" value="' + (c.dueDay||'') + '"></div>' +
    (State.accounts.length ? '<div class="field"><label for="ecPayAcc">Conta que paga a fatura</label><select id="ecPayAcc" name="payAcc">' +
      optionsHtml([{id: '', label: 'Automático (mesmo banco do cartão)'}].concat(State.accounts.map(function(a){ return {id: a.id, label: a.name}; })), c.payAccountId || '') + '</select>' +
      '<span class="field-hint">Vem marcada ao pagar a fatura. Dá para trocar na hora.</span></div>' : '') +
    '<fieldset class="brand-fieldset"><legend><span id="ecPreview"></span>Cor e ícone</legend>' + pickerHtml('ecP', c) + '</fieldset>';
}
export function readCardFields(name, limit, closing, due){
  name = String(name).trim();
  limit = money(limit); closing = Number(closing); due = Number(due);
  if (!name) return {error:'Dê um nome para o cartão.'};
  if (!(limit >= 0)) return {error:'Informe o limite do cartão.'};
  if (!(closing >= 1 && closing <= 31) || !(due >= 1 && due <= 31) || closing % 1 || due % 1) return {error:'Os dias de fechamento e vencimento vão de 1 a 31.'};
  return {name:name, limit:limit, closingDay:closing, dueDay:due};
}

export async function editCard(id){
  var c = findById(State.cards, id);
  await openModal({
    title: 'Editar cartão', body: cardFormBody(c),
    onOpen: function(modal){ wirePicker(modal, 'ecP', qs('#ecName', modal), qs('#ecPreview', modal)); },
    onSubmit: async function(form){
      var v = readCardFields(form.name.value, form.limit.value, form.closing.value, form.due.value);
      if (v.error) return v;
      Object.assign(v, readPicker(form, 'ecP'));
      if (form.payAcc) v.payAccountId = form.payAcc.value || null;
      await Store.update(k(), 'cards', id, v);
      Object.assign(c, v);
      renderCards(); populatePaymentSelect();
      toast('Cartão atualizado.');
    }
  });
}
