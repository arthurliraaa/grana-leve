/*
 * Início: os cartões da tela (quanto tenho, livre para gastar, gastos do mês com o gráfico, cartões, categorias, próximos
 * pagamentos, metas). Os números vêm prontos de dash-data.js; aqui ficam o desenho e os toques.
 * Estilo em css/home.css. A ordem dos blocos é a do index.html (#summaryCards).
 */
import {todayKey, formatDateBr, monthBounds, parseDate} from '../domain/dates.js';
import {hasTarget} from '../domain/goals.js';
import {fmtMoney, sumMoney} from '../domain/money.js';
import {statusForPct} from '../domain/budgets.js';
import {getPrefs} from '../data/session.js';
import {openTransfer, toggleInvoicePaid} from './accounts-tab.js';
import {payBill} from './bills.js';
import {cardArtHtml, pickCard} from './cards-tab.js';
import {payDebt} from './commitments-tab.js';
import {balanceLine, compactMoney, dailyFigures, monthName, plannedTotal, spendFigures, spendLines, spentCats, upcomingCommitments} from './dash-data.js';
import {openCategoryDetail} from './dash-details.js';
import {escapeHtml, icon, qs, qsa, resolveVar, toastAction} from './dom.js';
import {goalIcon, toneIcon} from './icons.js';
import {lineChart} from './line-chart.js';
import {openModal} from './modal.js';
import {calm, countMoney, ringHtml} from './motion.js';
import {invoicePdfButtonsHtml} from './reports.js';
import {routeOf, showTab} from './shell.js';
import {syncPrivacy} from './privacy.js';
import {State, accountBalance, catBadge, expenseCats} from './state.js';
import {setQuickFilter} from './tx-list.js';
import {openTxModal} from './tx-edit.js';

function byId(id){ return document.getElementById(id); }
function b(v, cls){ return '<strong class="tabular' + (cls ? ' ' + cls : '') + '">' + fmtMoney(v) + '</strong>'; }
function head(title, tools, id){ return '<div class="card-head"><h3' + (id ? ' id="' + id + '"' : '') + '>' + title + '</h3>' + (tools || '') + '</div>'; }
function moreLink(tab, text){ return '<a class="more-link" href="#/' + routeOf(tab) + '" data-go="' + tab + '">' + text + icon('chevron-right') + '</a>'; }
// “Detalhes” de um cartão: abre e fecha o quadro #sumD<n> sem redesenhar a tela (clique tratado em shell.js).
function moreBtn(n, title, text){
  var open = !!State.sumOpen[n];
  return '<button type="button" class="sum-more" data-sum-more="' + n + '" aria-expanded="' + open + '" aria-controls="sumD' + n + '" aria-label="' + (text ? text + ' (' + title + ')' : (open ? 'Esconder' : 'Ver') + ' detalhes de ' + title) + '">' + (text || 'Detalhes') + icon('chevron-right') + '</button>';
}
function details(n, html){ return '<div class="sum-details" id="sumD' + n + '"' + (State.sumOpen[n] ? '' : ' hidden') + '>' + html + '</div>'; }
function row(label, value, cls){ return '<div class="sum-row"><span>' + label + '</span><strong class="tabular ' + (cls || '') + '">' + value + '</strong></div>'; }
function neg(v){ return v < 0 ? 'neg-text' : ''; }
// “dia 20, em 3 dias”; no atraso, “venceu 12/11”.
export function dueText(date, late){
  if (!date) return '';
  var today = todayKey(), n = Math.round((parseDate(date).getTime() - parseDate(today).getTime()) / 86400000);
  if (late || n < 0) return '<span class="neg-text">venceu ' + formatDateBr(date) + '</span>';
  if (n === 0) return '<span class="soon">vence hoje</span>';
  if (n === 1) return '<span class="soon">vence amanhã</span>';
  return '<span' + (n <= 3 ? ' class="soon"' : '') + '>vence ' + formatDateBr(date) + ', em ' + n + ' dias</span>';
}

/* ---------- Quanto tenho (painel verde) ---------- */
var ACTS = [['expense', 'out', 'Gasto'], ['income', 'in', 'Ganho'], ['transfer', 'swap', 'Transferir'], ['pay', 'note', 'Pagar conta'], ['charge', 'receive', 'Cobrar'], ['simulate', 'calc', 'Simular']];
function renderHero(sp){
  var f = sp.f, t = f.t, hasAcc = sp.hasAcc, have = hasAcc ? sp.avail : f.balanceDone, month = monthName(0);
  // Sem conta e sem nenhum ganho lançado, “ganhos menos gastos” só daria um número negativo assustador: pede a conta em vez disso.
  var noBase = !hasAcc && !t.incomeDone && !f.expectedIncome && !t.incomeScheduled, two = Math.abs(sp.saldoMine - sp.saldoAll) >= 0.005, later = Math.abs(sp.endAll - sp.saldoAll) >= 0.005;
  var sub = hasAcc ? 'Disponível hoje em ' + State.accounts.length + (State.accounts.length > 1 ? ' contas' : ' conta') : noBase ? 'Cadastre uma conta (ou anote o que você recebe) para ver quanto você tem' : 'Saldo do mês: ganhos menos gastos até hoje';
  function flow(type, name, tone, label, v){ return '<button type="button" class="hero-flow" data-home-flow="' + type + '">' + toneIcon(name, tone) + '<span><small>' + label + ' em ' + month + '</small><strong class="tabular">' + fmtMoney(v) + '</strong></span></button>'; }
  byId('sumCard1').innerHTML =
    '<div class="hero-head"><h3 id="sumT1">Quanto tenho</h3><button type="button" class="icon-btn hide-values" data-hide-values></button></div>' +
    '<p class="sum-value tabular' + (!noBase && have < 0 ? ' neg-text' : '') + '">' + (noBase ? '—' : fmtMoney(have)) + '</p>' +
    '<p class="sum-sub"><span>' + sub + '</span>' + (hasAcc ? moreBtn(1, 'Quanto tenho') : '<a class="sum-more" href="#/contas" data-go="cartoes">Cadastrar conta' + icon('chevron-right') + '</a>') + '</p>' +
    (hasAcc ? details(1, State.accounts.map(function(a){ var v = accountBalance(a); return row(escapeHtml(a.name), fmtMoney(v), neg(v)); }).join('') + '<hr>' +
      row('Sobra depois de pagar o que falta', fmtMoney(sp.saldoAll), neg(sp.saldoAll)) + (two ? row('E se te devolverem', fmtMoney(sp.saldoMine), neg(sp.saldoMine)) : '') +
      (f.expectedIncome > 0 ? row('Ainda vai entrar neste mês', fmtMoney(f.expectedIncome)) : '') +
      (later ? row('Previsto no fim do mês', fmtMoney(sp.endAll), neg(sp.endAll)) + (Math.abs(sp.endMine - sp.endAll) >= 0.005 ? row('Previsto, se te devolverem', fmtMoney(sp.endMine), neg(sp.endMine)) : '') : '') +
      '<hr>' + row('Guardado nas metas', fmtMoney(f.savedInGoals)) + row('Me devem', fmtMoney(f.toReceive)) +
      '<p>' + (two ? '<button type="button" class="linklike" data-explain="devolver">O que é “se te devolverem”?</button>' : '') + moreLink('cartoes', 'Ver contas') + '</p>') : '') +
    '<div class="hero-flows">' + flow('income', 'in', 'var(--mint)', 'Entrou', t.incomeDone) + flow('expense', 'out', '#ffb59a', 'Saiu', sp.total) + '</div>' +
    '<div class="hero-acts" role="group" aria-label="Atalhos">' + ACTS.map(function(a){ return '<button type="button" data-home-act="' + a[0] + '"><span>' + icon(a[1]) + '</span>' + a[2] + '</button>'; }).join('') + '</div>';
  if (!noBase) countMoney(qs('.sum-value', byId('sumCard1')), 'have', have);
  syncPrivacy();
}

/* ---------- Livre para gastar ---------- */
// Sem contas cadastradas (ou sem nada nelas e nada a pagar), some.
export function renderDailyCard(){
  var el = byId('dailyCard');
  if (!el) return;
  var d = getPrefs().dailyOff ? null : dailyFigures(), wasOpen = !!(el.querySelector('details') || {}).open;
  el.hidden = !d || (!d.available && !d.total);
  syncSide();
  if (el.hidden){ el.innerHTML = ''; return; }
  el.classList.toggle('short', !(d.free > 0));
  var until = d.hasSalary ? 'até ' + formatDateBr(d.until) + ', quando cai o salário' : 'até o fim do mês', days = d.days + (d.days === 1 ? ' dia' : ' dias'), say, sub;
  if (d.free > 0){
    say = 'Você pode gastar ' + b(d.perDay) + ' por dia';
    sub = until + ' (' + days + ')' + (d.total > 0 ? ', com as contas pagas.' : '.');
  } else if (d.freeBack > 0){
    say = 'Só se te devolverem: ' + b(d.perDayBack) + ' por dia';
    sub = until + ' (' + days + '). Sem a devolução, faltam ' + b(-d.free) + ' para pagar o que vence antes.';
  } else {
    say = d.free < 0 ? 'Faltam ' + b(-d.free) + ' para pagar o que vence antes' : 'O que há nas contas dá justo para o que vence antes';
    sub = until + ' (' + days + ').' + (d.owed > 0.004 && d.free < 0 ? ' Contando a devolução, faltam ' + b(-d.freeBack) + '.' : '') +
      (d.biggest && d.free < 0 ? ' O maior pagamento é ' + escapeHtml(d.biggest.name) + ': ' + b(d.biggest.amount) + ' (' + formatDateBr(d.biggest.date) + ').' : '');
  }
  function li(label, value, cls){ return '<li' + (cls ? ' class="' + cls + '"' : '') + '><span>' + label + '</span><span class="tabular">' + value + '</span></li>'; }
  var shown = d.due.slice(0, 8), rest = d.due.slice(8), short = d.free < 0;
  // A barra: do que há nas contas, quanto já é das contas a pagar e quanto sobra. Faltando, a parte vermelha é o que não há.
  var parts = short ? [['var(--out)', Math.max(0, d.available), 'Nas contas'], ['var(--critical)', -d.free, 'Falta']] : [['var(--out)', d.total, 'Contas a pagar'], ['var(--brand)', d.free, 'Livre']];
  el.innerHTML = head(short ? 'Falta para pagar as contas' : 'Livre para gastar', '<button type="button" class="icon-btn daily-x" data-daily-hide aria-label="Ocultar este quadro" title="Ocultar este quadro (dá para voltar em Perfil)">' + icon('x') + '</button>') +
    '<p class="big-num' + (short ? ' neg-text' : '') + '">' + fmtMoney(Math.abs(d.free)) + '</p>' +
    '<p class="daily-head">' + say + '</p><p class="daily-sub">' + sub.charAt(0).toUpperCase() + sub.slice(1) + '</p>' +
    (d.available > 0 || short ? '<div class="parts" aria-hidden="true">' + parts.filter(function(p){ return p[1] > 0.004; }).map(function(p){ return '<i style="flex:' + p[1] + ';background:' + p[0] + '"></i>'; }).join('') + '</div>' +
      '<div class="keys">' + parts.map(function(p){ return '<span><i style="background:' + p[0] + '"></i>' + p[2] + ' <b>' + fmtMoney(p[1]) + '</b></span>'; }).join('') + '</div>' : '') +
    '<details class="daily-how"' + (wasOpen ? ' open' : '') + '><summary>Como chegamos nesse valor</summary><ul>' +
      li('Nas contas hoje', fmtMoney(d.available)) +
      shown.map(function(x){ return li('− ' + escapeHtml(x.name) + ' <small>' + (x.date < todayKey() ? 'atrasada, ' : '') + formatDateBr(x.date) + '</small>', fmtMoney(x.amount)); }).join('') +
      (rest.length ? li('− mais ' + rest.length + (rest.length === 1 ? ' pagamento' : ' pagamentos'), fmtMoney(sumMoney(rest, function(x){ return x.amount; }))) : '') +
      (d.due.length ? '' : li('Nada vence antes disso', fmtMoney(0))) +
      li(d.free < 0 ? 'Falta' : 'Sobra', fmtMoney(Math.abs(d.free)), 'daily-total') +
      (d.owed > 0.004 ? li('Parte de outras pessoas nesses pagamentos', fmtMoney(d.owed)) : '') +
    '</ul><p class="daily-note">' + (d.free > 0 && d.owed > 0.004 ? 'Se te devolverem: ' + b(d.perDayBack) + ' por dia. ' : '') + 'Não conta dívidas sem data, vales' + (d.incoming > 0.004 ? ' nem os ' + fmtMoney(d.incoming) + ' que ainda devem entrar antes disso' : ' nem ganhos que ainda vão entrar') + '.' +
      (d.hasSalary ? '' : ' <button type="button" class="linklike" data-salary-open="">Informe quando cai o seu salário</button>') + '</p></details>' +
    '<button type="button" class="ask-buy" data-home-act="simulate">' + icon('calc') + '<span><strong>Pensando em comprar algo?</strong><small>Veja antes se cabe no seu mês</small></span>' + icon('chevron-right') + '</button>';
  countMoney(qs('.big-num', el), 'free', Math.abs(d.free));
}
// Sem o quadro do dia nem os primeiros passos, o painel do saldo ocupa a linha inteira.
function syncSide(){
  var side = byId('homeSide');
  // Com o quadro do dia à vista, os primeiros passos descem para a linha dos avisos (ao lado, esticavam o painel do saldo).
  var steps = byId('firstSteps'), spot = byId('dailyCard').hidden ? side : qs('.home-notices');
  if (steps.parentNode !== spot) spot.append(steps);
  side.hidden = qsa(':scope > *', side).every(function(x){ return x.hidden; });
  byId('summaryCards').classList.toggle('solo', side.hidden);
}

/* ---------- Gastos do mês, com o gráfico ---------- */
function chartTicks(days){ return [1, 8, 15, 22, days].map(function(d){ return {i: d - 1, text: 'dia ' + d}; }); }
function pad(list, days, from){ var out = []; for (var i = 1; i <= days; i++) out.push(i >= from && i - from < list.length ? list[i - from] : null); return out; }
function renderSpend(sp){
  var el = byId('sumCard2'), t = sp.f.t, mp = sp.mp, planned = plannedTotal(monthBounds(0).key), spent = t.expenseDone, pct = planned > 0 ? spent / planned : 0, status = statusForPct(pct);
  var balance = sp.hasAcc ? balanceLine() : null, mode = State.homeChart === 'balance' && balance ? 'balance' : 'spend', two = Math.abs(sp.endMine - sp.endAll) >= 0.005;
  var tools = balance ? '<div class="segmented" role="group" aria-label="O que mostrar">' + [['spend', 'Gastos'], ['balance', 'Saldo']].map(function(x){ return '<button type="button" data-home-chart="' + x[0] + '" aria-pressed="' + (mode === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' : '';
  var others = sp.others > 0.004, mine = sp.total > 0 || planned > 0 ? 'Realmente seus: ' + b(sp.mine) + (others ? ', de outras pessoas ' + fmtMoney(sp.others) : '') : '';
  var left = mp.left > 0 ? 'Falta pagar ' + b(mp.left) + ' neste mês' + (sp.leftOthers > 0.004 || others ? ', dos quais ' + fmtMoney(mp.leftMine) + ' são seus' : '') : mp.paid > 0 ? 'Tudo pago neste mês por enquanto' : 'Nenhum pagamento pendente';
  var plan = planned > 0 ? '<div class="plan-line"><div class="progress" role="img" aria-label="' + Math.round(pct * 100) + '% do planejado"><span style="width:' + Math.min(100, pct * 100) + '%; background:' + (status === 'critical' ? 'var(--critical)' : status === 'warning' ? 'var(--warning)' : 'var(--brand)') + '"></span></div>' +
    '<span>' + Math.round(pct * 100) + '% de ' + fmtMoney(planned) + ' planejado' + (spent > planned ? ' (passou ' + fmtMoney(spent - planned) + ')' : '') + '</span></div>' : '';
  var byBank = mp.rows.length ?
    '<div class="bank-pay" role="table" aria-label="Pago, falta e parte sua, por banco"><div class="bp-row bp-head" role="row"><span role="columnheader">Banco</span><span role="columnheader">Pago</span><span role="columnheader">Falta</span><span role="columnheader">Seu</span></div>' +
      mp.rows.map(function(r){
        return '<a class="bp-row" role="row" href="#/' + routeOf(r.go) + '" data-go="' + r.go + '"><span role="cell">' + escapeHtml(r.name) + '</span><span role="cell" class="tabular">' + fmtMoney(r.paid) + '</span>' +
          '<strong role="cell" class="tabular' + (r.left > 0 ? '' : ' pos-text') + '">' + fmtMoney(r.left) + '</strong><span role="cell" class="tabular">' + fmtMoney(r.mine) + '</span></a>';
      }).join('') +
      '<div class="bp-row bp-total" role="row"><span role="cell">Total</span><span role="cell" class="tabular">' + fmtMoney(mp.paid) + '</span><strong role="cell" class="tabular">' + fmtMoney(mp.left) + '</strong><span role="cell" class="tabular">' + fmtMoney(mp.leftMine) + '</span></div></div>' +
      '<p class="sum-explain">“Seu” é a parte do que falta que é realmente sua: o que você paga ou adianta da fatura abate primeiro a sua parte. O resto é de outras pessoas.</p>' :
    '<p class="sum-explain">Nenhum pagamento neste mês ainda.</p>';
  el.innerHTML = head(mode === 'balance' ? 'Saldo no mês' : 'Gastos do mês', tools, 'sumT2') +
    (mode === 'balance' ?
      '<p class="sum-value tabular ' + neg(sp.endAll) + '">' + fmtMoney(sp.endAll) + '</p><p class="sum-sub">Previsto para o fim do mês, com as contas pagas' + (sp.f.expectedIncome > 0 ? ' e o que ainda vai entrar' : '') + (two ? '. Se te devolverem, ' + b(sp.endMine) : '') + '.</p>' :
      '<p class="sum-value tabular">' + fmtMoney(sp.total) + '</p><p class="sum-sub">' + (mine ? '<span class="sum-line">' + mine + '</span>' : '') + '<span class="sum-line">' + left + '</span></p>' + plan) +
    '<div class="home-chart" id="homeChart"></div>' + moreBtn(2, 'Gastos do mês', 'O que já paguei e o que falta, por banco') + details(2, byBank);
  countMoney(qs('.sum-value', el), 'spend-' + mode, mode === 'balance' ? sp.endAll : sp.total);
  drawChart(mode, balance);
}
function drawChart(mode, balance){
  var el = byId('homeChart'), today = Number(todayKey().slice(8, 10)), keys, table;
  function axis(v){ return compactMoney(v); }
  if (mode === 'balance'){
    var days = balance.days, past = pad(balance.past, days, balance.from), next = pad(balance.next, days, today), all = past.map(function(v, i){ return v === null ? next[i] : v; });
    el.innerHTML = '<div class="chart-box"></div>';
    lineChart(el.firstChild, {label: 'Saldo das contas dia a dia neste mês, com a previsão até o fim. Use as setas para ver cada dia.', count: days, ticks: chartTicks(days), axis: axis,
      series: [{color: 'var(--brand)', values: all, area: true, dashFrom: today - 1, dot: today - 1}],
      tip: function(i){ return all[i] === null ? null : ['Dia ' + (i + 1) + (i + 1 > today ? ', previsto' : ''), fmtMoney(all[i])]; }});
    keys = [['var(--brand)', 'Até hoje']].concat(balance.next.length > 1 ? [['dash', 'Previsto']] : []);
    table = tableHtml('Saldo das contas', ['Dia', 'Saldo'], all.map(function(v, i){ return v === null ? null : [i + 1, fmtMoney(v)]; }));
  } else {
    var s = spendLines(), n = s.now.days, now = pad(s.now.values, n, 1), before = pad(s.before.values.slice(0, n), n, 1);
    if (!s.now.values[s.now.values.length - 1] && !s.before.values[s.before.values.length - 1]){ el.innerHTML = '<p class="chart-empty">O gráfico aparece quando você anotar o primeiro gasto.</p>'; return; }
    for (var i = s.before.values.length; i < n; i++) before[i] = s.before.values[s.before.values.length - 1];   // mês passado mais curto: o último valor segue até o fim
    var had = before[n - 1] > 0;
    el.innerHTML = (s.gap === null ? '' : '<p class="chart-say">Até o dia ' + today + ', ' + (Math.abs(s.gap) < 0.005 ? 'o mesmo que no mês passado.' : b(Math.abs(s.gap)) + (s.gap > 0 ? ' a mais' : ' a menos') + ' que no mês passado.') + '</p>') + '<div class="chart-box"></div>';
    lineChart(el.lastChild, {label: 'Gastos somados dia a dia, este mês' + (had ? ' e o passado' : '') + '. Use as setas para ver cada dia.', count: n, ticks: chartTicks(n), axis: axis,
      series: [{color: 'var(--brand)', values: now, area: true, dot: today - 1}].concat(had ? [{color: 'var(--faded)', values: before}] : []),
      tip: function(i){ return ['Até o dia ' + (i + 1)].concat(now[i] === null ? [] : ['Este mês: ' + fmtMoney(now[i])], had ? ['Mês passado: ' + fmtMoney(before[i])] : []); }});
    keys = had ? [['var(--brand)', 'Este mês'], ['var(--faded)', 'Mês passado']] : [];
    table = tableHtml('Gastos somados dia a dia', ['Até o dia', 'Este mês'].concat(had ? ['Mês passado'] : []), now.map(function(v, i){ return [i + 1, v === null ? '' : fmtMoney(v)].concat(had ? [fmtMoney(before[i])] : []); }));
  }
  el.insertAdjacentHTML('beforeend', (keys.length ? '<div class="keys">' + keys.map(function(x){ return '<span><i' + (x[0] === 'dash' ? ' class="dash"' : ' style="background:' + x[0] + '"') + '></i>' + x[1] + '</span>'; }).join('') + '</div>' : '') + table);
}
// Os mesmos números do gráfico em tabela, para leitor de tela (um dia a cada sete, hoje e o último).
function tableHtml(caption, heads, rows){
  var today = Number(todayKey().slice(8, 10));
  return '<table class="sr-only"><caption>' + caption + '</caption><thead><tr>' + heads.map(function(x){ return '<th scope="col">' + x + '</th>'; }).join('') + '</tr></thead><tbody>' +
    rows.filter(function(r, i){ return r && (i % 7 === 0 || i + 1 === today || i === rows.length - 1); }).map(function(r){ return '<tr>' + r.map(function(c, n){ return n ? '<td>' + c + '</td>' : '<th scope="row">' + c + '</th>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
}

/* ---------- Meus cartões ---------- */
function renderDeck(){
  var el = byId('homeCards'), cards = State.cards, n = cards.length;
  el.hidden = !n && !State.transactions.length;
  if (el.hidden) return;
  var at = State.homeCard = n ? Math.min(State.homeCard || 0, n - 1) : 0;
  qs('#homeDeck', el).innerHTML = n ? '<div class="deck" style="--n:' + Math.min(n, 3) + '">' + cards.map(function(c, i){
      return cardArtHtml(c, {tag: 'button', attrs: 'type="button" data-home-card="' + i + '"', cls: 'deck-card'});
    }).join('') + '</div>' + (n > 1 ? '<div class="deck-dots">' + cards.map(function(c, i){ return '<button type="button" data-home-dot="' + i + '" aria-label="Mostrar o cartão ' + escapeHtml(c.name) + '"></button>'; }).join('') + '</div>' : '') :
    '<div class="empty-state">' + icon('card') + '<p>Cadastre seu cartão para ver a fatura e o limite aqui.</p><a class="btn btn-ghost btn-sm" href="#/contas" data-go="cartoes">Cadastrar cartão</a></div>';
  var bar = byId('invPdfBar'); bar.hidden = !n; bar.innerHTML = n ? invoicePdfButtonsHtml() : '';
  turnDeck(at);
}
// Cartão da frente: os outros aparecem por trás. Tocar num de trás traz para a frente; tocar no da frente abre a fatura dele.
function turnDeck(at){
  var list = qsa('#homeDeck .deck-card'), n = list.length, old = list[State.homeCard];
  if (old && State.homeCard !== at && !calm()){ old.classList.add('out'); old.addEventListener('animationend', function(){ old.classList.remove('out'); }, {once: true}); }
  State.homeCard = at;
  list.forEach(function(c, i){ var k = (i - at + n) % n; c.style.setProperty('--k', k); c.classList.toggle('front', k === 0); c.classList.toggle('far', k > 2); c.tabIndex = k ? -1 : 0; if (k) c.setAttribute('aria-hidden', 'true'); else c.removeAttribute('aria-hidden'); });
  qsa('#homeDeck [data-home-dot]').forEach(function(d, i){ if (i === at) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
}

// Os cartões passam sozinhos. Espera enquanto a pessoa está neles (mouse, teclado), com janela aberta ou com a pilha fora da vista;
// tocar num cartão ou numa bolinha para de vez, até sair do Início e voltar. Com “reduzir movimento”, não passam.
var DECK_SECONDS = 5, deckWait = 0, deckHeld = false, deckOver = false;
function tickDeck(){
  var deck = byId('homeDeck'), box = deck.getBoundingClientRect(), n = State.cards.length;
  if (!box.height) deckHeld = deckOver = false;
  var busy = deckHeld || n < 2 || document.hidden || calm() || box.bottom < 80 || box.top > innerHeight - 80 || qs('.modal') || qs('#homeDeck :focus-visible') || deckOver;
  deckWait = busy ? 0 : deckWait + 1;
  if (deckWait < DECK_SECONDS) return;
  deckWait = 0;
  turnDeck((State.homeCard + 1) % n);
}

/* ---------- Para onde foi ---------- */
function renderWhere(sp){
  var el = byId('homeWhere'), anyOthers = sp.others > 0.004, mine = anyOthers && State.donutScope === 'mine', by = spentCats(mine);
  var list = expenseCats().filter(function(c){ return by[c.id] > 0; }).map(function(c){ return {id: c.id, label: c.label, color: c.color, value: by[c.id]}; }).sort(function(x, y){ return y.value - x.value; });
  el.hidden = !list.length;
  if (el.hidden) return;
  // Até 6 fatias; o resto vira “Outras categorias”, para o anel continuar legível.
  var total = sumMoney(list, function(x){ return x.value; }), top = list.length > 7 ? list.slice(0, 6) : list, rest = list.slice(top.length);
  if (rest.length) top = top.concat([{id: '', label: 'Outras ' + rest.length, color: 'var(--faded)', value: sumMoney(rest, function(x){ return x.value; })}]);
  var r = 78, c = 2 * Math.PI * r, gap = top.length > 1 ? 3 : 0, at = 0;
  var rings = top.map(function(x, i){
    var len = x.value / total * c, dash = Math.max(1, len - gap), off = -at; at += len;
    return '<circle class="slice" cx="90" cy="90" r="' + r + '" data-i="' + i + '" style="stroke:' + resolveVar(x.color, el) + ';--c:' + c.toFixed(1) + ';--n:' + i + '" stroke-dasharray="' + dash.toFixed(1) + ' ' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/>';
  }).join('');
  el.innerHTML = head('Para onde foi', anyOthers ? '<div class="segmented" role="group" aria-label="O que o gráfico mostra"><button type="button" data-home-scope="all" aria-pressed="' + !mine + '">Total</button><button type="button" data-home-scope="mine" aria-pressed="' + mine + '">Só meu</button></div>' : moreLink('relatorios', 'Ver gráficos')) +
    '<div class="where"><div class="where-ring"><svg viewBox="0 0 180 180" aria-hidden="true"><g transform="rotate(-90 90 90)">' + rings + '</g></svg><p><small>' + (mine ? 'Só seus' : 'Total') + '</small><strong class="tabular">' + fmtMoney(total) + '</strong></p></div>' +
    '<ul class="where-list">' + top.map(function(x, i){
      var pct = Math.round(100 * x.value / total) || '<1', inner = '<i style="background:' + resolveVar(x.color, el) + '"></i><span>' + escapeHtml(x.label) + '</span><strong class="tabular">' + fmtMoney(x.value) + '</strong><small>' + pct + '%</small>';
      return '<li>' + (x.id ? '<button type="button" data-home-cat="' + escapeHtml(x.id) + '" data-i="' + i + '">' + inner + '</button>' : '<span data-i="' + i + '">' + inner + '</span>') + '</li>';
    }).join('') + '</ul></div>';
}

/* ---------- Próximos pagamentos ---------- */
function payRow(c, i){
  var badge = c.kind === 'bill' ? catBadge(c.category, 'expense') : toneIcon(c.kind === 'invoice' ? 'card' : 'note', c.kind === 'invoice' ? 'var(--brand)' : 'var(--cat-9)');
  var urgent = c.kind === 'debt' && c.urgency === 'alta' ? '<span class="neg-text">urgente</span>' : '';   // dívida não tem data: a urgência explica a ordem
  var when = [dueText(c.date, c.late), urgent, escapeHtml(c.note || '')].filter(Boolean).join(', ');
  return '<li class="pay-row">' + badge + '<a class="sum-row-link" href="#/' + routeOf(c.go) + '" data-go="' + c.go + '"><strong>' + escapeHtml(c.title) + '</strong><small>' + when + '</small></a>' +
    '<strong class="tabular pay-amount">' + fmtMoney(c.amount) + '</strong><button type="button" class="btn btn-ghost btn-sm" data-home-pay="' + i + '" aria-label="Pagar ' + escapeHtml(c.title) + '">Pagar</button></li>';
}
function renderNext(){
  var list = upcomingCommitments(), el = byId('sumCard3'), n = 5;
  var empty = !State.cards.length && !State.bills.length && !State.debts.length;
  el.innerHTML = head('Próximos pagamentos', list.length ? '<span class="count-badge">' + list.length + '</span>' : '', 'sumT3') +
    (list.length ? '<ul class="pay-list">' + list.slice(0, n).map(payRow).join('') + '</ul>' +
        (list.length > n ? moreBtn(3, 'Próximos pagamentos', 'Ver mais ' + (list.length - n)) + details(3, '<ul class="pay-list">' + list.slice(n).map(function(c, i){ return payRow(c, i + n); }).join('') + '</ul>') : '') +
        (list.some(function(c){ return c.kind === 'invoice'; }) ? '<p class="sum-explain">A fatura aparece com tudo o que falta pagar, inclusive a parte de outras pessoas.</p>' : '') :
      '<div class="empty-state">' + icon('done') + '<p class="sum-value-text">Nada pendente</p><p>' + (empty ? 'Cadastre cartões, contas fixas e dívidas para ver aqui o que vem pela frente.' : 'Sem faturas, contas fixas nem dívidas para pagar.') + '</p>' + moreLink('fixas', 'Ver contas fixas') + '</div>');
}
function pay(c){
  if (c.kind === 'invoice') toggleInvoicePaid(c.card.id, c.key); else if (c.kind === 'bill') payBill(c.id, c.key); else payDebt(c.id);
}
// Atalho “Pagar conta”: a lista do que vence primeiro, com um toque para pagar.
function openPayList(){
  var list = upcomingCommitments();
  openModal({title: 'O que você quer pagar?', submitLabel: null, cancelLabel: 'Fechar',
    body: list.length ? '<ul class="pay-list">' + list.map(payRow).join('') + '</ul>' : '<div class="empty-state">' + icon('done') + '<p>Nada para pagar agora.</p><button type="button" class="btn btn-ghost btn-sm" data-home-newbill>Cadastrar conta fixa</button></div>',
    onOpen: function(modal, close){
      modal.addEventListener('click', function(e){
        var btn = e.target.closest('[data-home-pay]'), go = e.target.closest('[data-go]');
        if (!btn && !go && !e.target.closest('[data-home-newbill]')) return;
        e.preventDefault(); e.stopPropagation();
        close(null);
        setTimeout(function(){ if (btn) pay(list[Number(btn.getAttribute('data-home-pay'))]); else showTab(go ? go.getAttribute('data-go') : 'fixas'); }, 0);
      });
    }});
}

/* ---------- Metas ---------- */
function renderHomeGoals(){
  var el = byId('homeGoals'), live = State.goals.filter(function(g){ return !g.deletedAt; });
  // Primeiro as mais perto de terminar; as sem valor alvo, no fim.
  function pct(g){ return hasTarget(g) ? Math.min(100, 100 * (Number(g.currentAmount) || 0) / Number(g.targetAmount)) : -1; }
  var open = live.filter(function(g){ return pct(g) < 100; }).sort(function(x, y){ return pct(y) - pct(x); });
  el.hidden = !live.length && !State.transactions.length;
  if (el.hidden) return;
  el.innerHTML = head('Metas', live.length ? moreLink('metas', 'Ver metas') : '') + (open.length ? '<ul class="goal-list">' + open.slice(0, 3).map(function(g){
      var p = pct(g);
      return '<li><a href="#/metas" data-go="metas">' + ringHtml(Math.max(0, p), goalIcon(g.name)) + '<span><strong>' + escapeHtml(g.name) + '</strong><small>' + fmtMoney(g.currentAmount || 0) + (p < 0 ? ' guardados' : ' de ' + fmtMoney(g.targetAmount)) + '</small></span>' + (p < 0 ? '' : '<strong class="tabular">' + Math.floor(p) + '%</strong>') + '</a></li>';
    }).join('') + '</ul>' : '<div class="empty-state">' + icon('target') + '<p>' + (live.length ? 'Todas as suas metas foram concluídas.' : 'Guarde para uma viagem, uma reserva ou o que você quiser.') + '</p><a class="btn btn-ghost btn-sm" href="#/metas" data-go="metas">Criar uma meta</a></div>');
}

export function renderSummary(){
  var sp = spendFigures();
  renderHero(sp);
  renderDailyCard();
  renderSpend(sp);
  renderDeck();
  renderWhere(sp);
  renderNext();
  renderHomeGoals();
}

// Toques do Início. Chamado uma vez, na abertura do app.
export function wireHomeCards(){
  var tab = byId('tab-dashboard');
  tab.addEventListener('click', function(e){
    var el;
    if ((el = e.target.closest('[data-home-act]'))){
      var act = el.getAttribute('data-home-act');
      if (act === 'expense' || act === 'income') openTxModal({type: act});
      else if (act === 'transfer'){ if (State.accounts.length > 1) openTransfer(); else toastAction('Para transferir, cadastre duas contas.', 'Cadastrar', function(){ showTab('cartoes'); }); }
      else if (act === 'pay') openPayList();
      else showTab(act === 'charge' ? 'receber' : 'simular');
    } else if ((el = e.target.closest('[data-home-flow]'))){ showTab('lanc'); setQuickFilter(el.getAttribute('data-home-flow')); }
    else if ((el = e.target.closest('[data-home-chart]'))){ State.homeChart = el.getAttribute('data-home-chart'); renderSpend(spendFigures()); qs('[data-home-chart="' + State.homeChart + '"]', tab).focus(); }
    else if ((el = e.target.closest('[data-home-scope]'))){ State.donutScope = el.getAttribute('data-home-scope'); renderWhere(spendFigures()); qs('[data-home-scope="' + State.donutScope + '"]', tab).focus(); }
    else if ((el = e.target.closest('[data-home-cat]'))) openCategoryDetail(el.getAttribute('data-home-cat'));
    else if ((el = e.target.closest('[data-home-pay]'))) pay(upcomingCommitments()[Number(el.getAttribute('data-home-pay'))]);
    else if ((el = e.target.closest('[data-home-dot]'))) turnDeck(Number(el.getAttribute('data-home-dot')));
    else if ((el = e.target.closest('[data-home-card]'))){ var i = Number(el.getAttribute('data-home-card')); if (i === State.homeCard){ pickCard(State.cards[i].id); showTab('cartoes'); } else turnDeck(i); }
  });
  // O dedo que só rola a página por cima da pilha adia a troca, mas não para de vez: quem para é o toque.
  byId('homeDeck').addEventListener('pointerdown', function(){ deckWait = 0; });
  byId('homeDeck').addEventListener('pointerover', function(e){ deckOver = e.pointerType === 'mouse'; });
  byId('homeDeck').addEventListener('pointerleave', function(){ deckOver = false; });
  byId('homeDeck').addEventListener('click', function(){ deckHeld = true; });
  setInterval(tickDeck, 1000);
  // Passar por uma categoria destaca a fatia dela, e o contrário.
  function light(e){
    var hit = e.type === 'pointerleave' ? null : e.target.closest('[data-i]'), at = hit ? hit.getAttribute('data-i') : '';
    qsa('#homeWhere [data-i]').forEach(function(x){ x.classList.toggle('dim', at !== '' && x.getAttribute('data-i') !== at); });
  }
  if (!calm()){ byId('homeWhere').addEventListener('pointerover', light); byId('homeWhere').addEventListener('pointerleave', light); }
}
