/*
 * Conselhos: card no Início (os 3 que mais pesam) e aba com todos. As regras ficam em domain/advice.js.
 * Cada conselho pode ser dispensado no mês (guarda em preferências, no aparelho).
 */
import {monthBounds, todayKey} from '../domain/dates.js';
import {fmtMoney} from '../domain/money.js';
import {budgetsFor, alertPercent} from '../domain/budgets.js';
import {buildAdvice} from '../domain/advice.js';
import {getPrefs, setPref} from '../data/session.js';
import {qs, escapeHtml, icon, toast} from './dom.js';
import {State, catLabel, catOf, setBudget, budgetLocked} from './state.js';
import {categoryIcon, toneIcon} from './icons.js';
import {calm} from './motion.js';
import {tipListHtml, tipsOf} from './learn-tab.js';
import {nextMonthInvoices} from './home-tab.js';
import {renderBudgets} from './planning-tab.js';
import {showTab} from './shell.js';

var wired = false;
function dismissedNow(){ return (getPrefs().adviceDismissed || {})[monthBounds(0).key] || {}; }
// Conselhos do mês atual, sem os dispensados.
export function currentAdvice(all){
  if (!State.session) return [];
  var key = monthBounds(0).key;
  var next = nextMonthInvoices();
  var advice = buildAdvice({today: todayKey(), transactions: State.transactions, plan: budgetsFor(State.budgetBase, State.budgetMonths, key),
    catName: function(id){ return catLabel(id, 'expense'); }, receivables: State.receivables, goals: State.goals, nearPct: alertPercent(getPrefs().budgetAlertPct) / 100, nextCommitted: next.mine + next.fixedTotal});
  var hide = dismissedNow();
  return all ? advice : advice.filter(function(a){ return !hide[a.id]; });
}
var GROUP = {warn: 'Pedem atenção', tip: 'Ideias para guardar mais', good: 'Boas notícias'};
var TONE = {warn: 'var(--warning)', tip: 'var(--brand)', good: 'var(--good)'};
var ICON = {nolimit: 'sliders', savings: 'piggy', commit: 'calendar', receive: 'receive', goaloff: 'target', goal: 'target', good: 'check'};
// Ícone do assunto: a categoria de que o conselho fala (id "over:lazer") ou o tema dele, na cor do tipo (atenção, ideia, boa notícia).
function badge(a){
  var cat = /^(over|near|spike|small)$/.test(a.kind) ? a.id.slice(a.kind.length + 1) : '';
  if (cat) return '<span class="tone" style="--tone:' + TONE[a.tone] + '" aria-hidden="true">' + categoryIcon(catOf(cat, 'expense')) + '</span>';
  return toneIcon(a.id === 'savings:neg' ? 'trend-down' : ICON[a.kind] || 'bulb', TONE[a.tone]);
}
// Para onde o botão leva. As categorias do mês ficam em Relatórios e os limites, na tela Orçamento.
function actionOf(a){
  if (!a.action || a.action.type === 'limit') return a.action || null;
  return {type: 'go', tab: a.action.tab === 'dashboard' ? 'relatorios' : a.action.tab, label: a.action.label.replace('planejamento', 'orçamento')};
}
// O texto vem com várias frases: à vista fica até a primeira que traz um número; o resto abre em “Entenda”.
function splitText(a){
  var parts = a.text.split(/(?<=[.?!]) (?=[A-ZÀ-Ú])/), n = parts.findIndex(function(p){ return /\d/.test(p); });
  return {lead: parts.slice(0, Math.max(0, n) + 1).join(' '), rest: parts.slice(Math.max(0, n) + 1).join(' ')};
}
// Conselho completo (aba): ícone, título, a frase com o número, o botão que resolve e, recolhido, o porquê e o que fazer.
function itemHtml(a){
  var t = splitText(a), go = actionOf(a), id = escapeHtml(a.id);
  var act = !go ? '' : go.type === 'limit' ?
    '<button type="button" class="btn btn-primary btn-sm" data-advice-limit="' + escapeHtml(go.cat + ':' + go.amount) + '">' + escapeHtml(go.label) + '</button>' :
    '<button type="button" class="btn btn-ghost btn-sm" data-advice-go="' + escapeHtml(go.tab) + '">' + escapeHtml(go.label) + '</button>';
  return '<li class="advice-item ' + a.tone + '">' + badge(a) + '<div class="ai-body"><h4>' + escapeHtml(a.title) + '</h4>' +
    '<p class="ai-text">' + escapeHtml(a.todo ? t.lead : a.text) + '</p>' +
    (a.saving > 0 ? '<p class="advice-gain">Dá para liberar cerca de ' + fmtMoney(a.saving) + '</p>' : '') +
    '<div class="ai-act">' + act +
      (a.todo ? '<button type="button" class="btn btn-sm ai-off ai-why" data-advice-why aria-expanded="false" aria-label="Entenda: ' + escapeHtml(a.title) + '">Entenda' + icon('chevron-right') + '</button>' : '') +
      (a.id === 'good:calm' ? '' : '<button type="button" class="btn btn-sm ai-off" data-advice-dismiss="' + id + '" aria-label="Dispensar: ' + escapeHtml(a.title) + '">Dispensar</button>') + '</div>' +
    (a.todo ? '<div class="ai-more"><div>' + (t.rest ? '<p>' + escapeHtml(t.rest) + '</p>' : '') + '<p><strong>O que fazer:</strong> ' + escapeHtml(a.todo) + '</p></div></div>' : '') +
    '</div></li>';
}
// Linha do Início: ícone, título, a frase com o número e o link que resolve.
function miniHtml(a){
  var go = actionOf(a), toTab = go && go.type === 'go';
  return '<li class="advice-mini ' + a.tone + '">' + badge(a) + '<div class="ai-body"><h4>' + escapeHtml(a.title) + '</h4><p class="ai-text">' + escapeHtml(splitText(a).lead) + '</p>' +
    '<button type="button" class="more-link" data-advice-go="' + escapeHtml(toTab ? go.tab : 'conselhos') + '">' + escapeHtml(toTab ? go.label : 'Ver o conselho') + icon('chevron-right') + '</button></div></li>';
}
// Só redesenha quando algo mudou: o que a pessoa abriu continua aberto e nada pisca.
function paint(el, html){ if (el._html !== html){ el._html = html; el.innerHTML = html; } }
export function renderAdvice(){
  var card = document.getElementById('adviceCard'), list = document.getElementById('adviceList');
  if (!card || !list) return;
  var shown = currentAdvice(false);
  [card, list].forEach(function(el){ if (!el._adviceWired){ el._adviceWired = true; el.addEventListener('click', onClick); } });
  // Início: os 3 que mais pesam.
  card.hidden = !State.session || !State.transactions.length || !shown.length;
  paint(card, card.hidden ? '' : '<div class="card-head"><h3>Conselhos do mês</h3><button type="button" class="more-link" data-advice-go="conselhos">Ver todos (' + shown.length + ')' + icon('chevron-right') + '</button></div>' +
    '<ul class="advice-minis">' + shown.slice(0, 3).map(miniHtml).join('') + '</ul>');
  // Aba: um cartão por grupo, o que pede atenção primeiro.
  paint(list, !shown.length ? '<div class="card empty-state">' + icon('check') + '<p>Você dispensou todos os conselhos deste mês. Eles voltam no próximo.</p></div>' :
    ['warn', 'tip', 'good'].map(function(t){
      var items = shown.filter(function(a){ return a.tone === t; });
      return items.length ? '<section class="card advice-group"><div class="card-head"><h3>' + GROUP[t] + '</h3>' + (items.length > 1 ? '<span class="pill">' + items.length + '</span>' : '') + '</div><ul class="advice-list">' + items.map(itemHtml).join('') + '</ul></section>' : '';
    }).join(''));
  var tips = document.getElementById('adviceTips');
  if (tips) paint(tips, '<div class="card-head"><h3>Aprenda em um minuto</h3><a class="more-link" href="#/aprenda" data-go="aprenda">Ver tudo' + icon('chevron-right') + '</a></div>' + tipListHtml(tipsOf('tip').slice(0, 4)));
  var restore = qs('#adviceRestore');
  if (restore) restore.hidden = !Object.keys(dismissedNow()).length;
}
// O conselho dispensado encolhe antes de a lista ser redesenhada.
function fold(el){
  if (!el || calm() || !el.animate) return Promise.resolve();
  el.style.overflow = 'hidden';
  return el.animate([{height: el.offsetHeight + 'px', opacity: 1}, {height: 0, paddingBlock: 0, opacity: 0}], {duration: 240, easing: 'ease-out', fill: 'forwards'}).finished.catch(function(){});
}
async function onClick(e){
  var b;
  if ((b = e.target.closest('[data-advice-go]'))){ showTab(b.getAttribute('data-advice-go')); return; }
  if ((b = e.target.closest('[data-advice-why]'))){ b.setAttribute('aria-expanded', String(b.closest('.advice-item').classList.toggle('is-open'))); return; }
  if ((b = e.target.closest('[data-advice-dismiss]'))){
    var all = getPrefs().adviceDismissed || {}, key = monthBounds(0).key;
    all[key] = Object.assign({}, all[key] || {}); all[key][b.getAttribute('data-advice-dismiss')] = true;
    var keep = {}; Object.keys(all).forEach(function(m){ if (m >= key) keep[m] = all[m]; });
    setPref('adviceDismissed', keep); await fold(b.closest('.advice-item')); renderAdvice(); return;
  }
  if ((b = e.target.closest('[data-advice-limit]'))){
    var parts = b.getAttribute('data-advice-limit').split(':'), key2 = monthBounds(0).key;
    if (budgetLocked(key2)) return;
    await setBudget(key2, parts[0], Number(parts[1]));
    renderBudgets(); renderAdvice();
    toast('Limite de ' + catLabel(parts[0], 'expense') + ' definido em ' + fmtMoney(Number(parts[1])) + ' para este mês. Dá para ajustar no Orçamento.');
  }
}
export function wireAdvice(){
  if (wired) return;
  wired = true;
  var r = document.getElementById('adviceRestore');
  if (r) r.addEventListener('click', function(){
    var all = getPrefs().adviceDismissed || {}; delete all[monthBounds(0).key]; setPref('adviceDismissed', all); renderAdvice();
  });
}
