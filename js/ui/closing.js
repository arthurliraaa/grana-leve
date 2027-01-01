/*
 * Fechamento do mês: uma tela curta com o que aconteceu num mês que acabou (o passado, por padrão), comparado com o anterior:
 * quanto sobrou, para onde foi, o maior gasto e o que ainda te devem. As contas ficam em domain/closing.js.
 */
import {fmtMoney} from '../domain/money.js';
import {formatDateBr, monthBounds, monthLabelOf, shiftMonthKey, todayKey, monthsBetween} from '../domain/dates.js';
import {monthClosing} from '../domain/closing.js';
import {recvRemaining} from '../domain/receivables.js';
import {setPref} from '../data/session.js';
import {escapeHtml, icon} from './dom.js';
import {openModal} from './modal.js';
import {State, catBadge, catLabel} from './state.js';
import {showTab} from './shell.js';
import {renderTransactionsTab} from './tx-list.js';
import {renderClosingCard} from './home-tab.js';

function money(v){ return '<strong class="tabular">' + fmtMoney(v) + '</strong>'; }
function monthName(key){ return monthLabelOf(key).split(' de ')[0]; }
// “22% a mais” / “12% a menos” / “igual”, para o gasto (menos é melhor).
function moreLess(pct){ return pct === null ? '' : Math.abs(pct) < 1 ? 'praticamente igual' : Math.abs(pct) + '% ' + (pct > 0 ? 'a mais' : 'a menos'); }

// key: o mês a mostrar (padrão: o mês passado).
export async function openClosing(key){
  var cur = monthBounds(0).key;
  key = key || shiftMonthKey(cur, -1);
  var prev = shiftMonthKey(key, -1), c = monthClosing(State.transactions, key, prev, todayKey());
  setPref('closingSeen', key);
  renderClosingCard();
  var owing = State.receivables.filter(function(r){ return !r.forgiven && recvRemaining(r) > 0.004; });
  var owed = owing.reduce(function(s, r){ return s + recvRemaining(r); }, 0);
  var head, sub = [];
  if (c.income > 0){
    head = c.balance >= 0 ? 'Sobrou ' + money(c.balance) : 'Faltou ' + money(-c.balance);
    sub.push('Entraram ' + money(c.income) + ' e saíram ' + money(c.expense) + ' (a sua parte).');
    if (c.balance > 0 && c.keptPct !== null) sub.push('Você ficou com ' + c.keptPct + '% do que entrou.');
  } else {
    head = 'Saíram ' + money(c.expense);
    sub.push('Nenhum ganho foi lançado em ' + monthName(key) + ', então não dá para dizer quanto sobrou.');
  }
  var cmp = c.expenseDeltaPct === null ? '' : '<p class="cl-cmp">Você gastou <strong>' + moreLess(c.expenseDeltaPct) + '</strong> do que em ' + monthName(prev) + ' (' + fmtMoney(c.prev.expense) + ').</p>';
  var cats = c.top.length ? '<h4 class="cl-h">Para onde foi</h4><ul class="cl-list">' + c.top.map(function(x){
    var d = Math.abs(x.delta) < 0.005 ? '' : '<small class="' + (x.delta > 0 ? 'cl-up' : 'cl-down') + '">' + icon(x.delta > 0 ? 'trend-up' : 'trend-down') + fmtMoney(Math.abs(x.delta)) + (x.delta > 0 ? ' a mais' : ' a menos') + '</small>';
    return '<li>' + catBadge(x.id, 'expense') + '<span class="cl-name">' + escapeHtml(catLabel(x.id, 'expense')) + d + '</span><span class="tabular cl-val">' + fmtMoney(x.amount) + '</span></li>';
  }).join('') + '</ul>' : '';
  var big = c.biggest ? '<h4 class="cl-h">Maior gasto</h4><ul class="cl-list"><li class="cl-big">' + catBadge(c.biggest.category, 'expense') + '<span class="cl-name">' + escapeHtml(c.biggest.description || catLabel(c.biggest.category, 'expense')) + '<small>' + formatDateBr(c.biggest.date) + '</small></span>' + money(c.biggest.amount) + '</li></ul>' : '';
  var others = (c.others > 0.004 ? '<p class="cl-line">Pago por você para outras pessoas: ' + money(c.others) + ' (fora das contas acima).</p>' : '') +
    (owing.length ? '<p class="cl-line">Ainda te devem ' + money(owed) + ' ao todo (' + owing.length + (owing.length === 1 ? ' pessoa' : ' pessoas') + ' ou compromissos).</p>' : '');
  var go = await openModal({
    title: 'Fechamento de ' + monthLabelOf(key), wide: true, submitLabel: 'Ver os lançamentos de ' + monthName(key), cancelLabel: 'Fechar',
    body: '<p class="cl-head">' + head + '</p>' + sub.map(function(s){ return '<p class="cl-sub">' + s + '</p>'; }).join('') + cmp + cats + big + others,
    onSubmit: function(){ return true; }
  });
  if (!go) return;
  State.txMonthOffset = monthsBetween(cur, key);
  showTab('lancamentos');
  renderTransactionsTab();
}
