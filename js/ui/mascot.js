/*
 * Grana, o ajudante do app: um balão de conversa com a folha da marca, que tira dúvidas.
 *   - Página inicial (sem conta): o balão grande e uma conversa para perguntar o que o app pode fazer, mais as novidades.
 *   - Início (com conta): o balão no cantinho, que dá dicas e abre a conversa ao toque; e o cartão de novidades.
 * Esta parte é leve e fica sempre carregada (desenho, animação, dicas). A conversa e o entendimento das perguntas
 * (domain/mascot.js + ui/mascot-chat.js) só são baixados na primeira vez que alguém conversa.
 */
import {CHANGELOG} from '../domain/changelog.js';
import {formatDateFull} from '../domain/dates.js';
import {getPrefs, setPref} from '../data/session.js';
import {escapeHtml, icon, toast} from './dom.js';
import {State} from './state.js';
import {mascotSvg, nextId} from './mascot-art.js';
export {mascotSvg};
import {withPart, showTab} from './shell.js';
import {newsCardRelease, dismissNewsCard, openWhatsNew} from './whats-new.js';

var reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function setMood(svg, mood, ms){
  if (!svg) return;
  svg.setAttribute('data-mood', mood);
  clearTimeout(svg._moodT);
  if (ms) svg._moodT = setTimeout(function(){ svg.setAttribute('data-mood', 'idle'); }, ms);
}
function jump(el){
  if (reduce || !el) return;
  el.classList.remove('gr-jump'); void el.offsetWidth; el.classList.add('gr-jump');
  setTimeout(function(){ el.classList.remove('gr-jump'); }, 700);
}

/* ---------- conversa (carregada só ao conversar) ---------- */
export function chatHtml(member){
  var inId = nextId();
  var greet = member ? 'Oi' + (State.session && State.session.name ? ', ' + escapeHtml(State.session.name.split(' ')[0]) : '') + '! Qual é a sua dúvida sobre o app?'
    : 'Oi! O que você quer saber sobre o Grana Leve?';
  return '<div class="gr-chat" data-gr-chat="' + (member ? 'member' : 'visitor') + '">' +
    '<div class="gr-log" role="log" aria-live="polite" aria-label="Perguntas e respostas"><div class="gr-msg bot"><span class="gr-avatar">' + mascotSvg('happy') + '</span><p>' + greet + '</p></div></div>' +
    '<div class="gr-chips" data-gr-chips>' + ['Lançar gastos e ganhos', 'Importar extrato do banco', 'Salário líquido, 13º e férias', 'Metas e guardar dinheiro', 'Preço'].map(function(c){ return '<button type="button" class="gr-chip" data-gr-chip="' + escapeHtml(c) + '">' + escapeHtml(c) + '</button>'; }).join('') + '</div>' +
    '<div class="gr-form" data-gr-form><label class="sr-only" for="grIn' + inId + '">Sua pergunta</label><input id="grIn' + inId + '" name="q" type="text" maxlength="200" autocomplete="off" placeholder="Escreva sua pergunta…" enterkeyhint="send"><button class="btn btn-primary" type="button" data-gr-send>Perguntar</button></div>' +
    '<p class="gr-note">A resposta sai do seu próprio aparelho: o que você escreve aqui não é enviado a lugar nenhum.</p></div>';
}
function interact(root, what){ withPart('mascotChat', function(m){ m.interact(root, what, {member: root.getAttribute('data-gr-chat') === 'member'}); }); }

/* ---------- página inicial (sem conta) ---------- */
export function renderLanding(){
  var meet = document.getElementById('meetGrana');
  if (meet && !meet.getAttribute('data-ready')){
    meet.setAttribute('data-ready', '1');
    meet.querySelector('[data-gr-stage]').innerHTML = '<button type="button" class="gr-big" data-gr-poke aria-label="Fazer uma pergunta">' + mascotSvg('happy') + '</button>';
    meet.querySelector('[data-gr-chatbox]').innerHTML = chatHtml(false);
    watchLandingBig();
  }
  var news = document.getElementById('landingNews'), rel = CHANGELOG[0];
  if (news && rel){
    news.innerHTML = '<h2>Novidades <small class="tx-meta">' + formatDateFull(rel.id) + ' · ' + escapeHtml(rel.title) + '</small></h2><div class="news-grid">' +
      rel.items.map(function(it){ return '<article class="news-item"><h3>' + escapeHtml(it.title) + '</h3><p>' + escapeHtml(it.text) + '</p></article>'; }).join('') + '</div>';
  }
}

/* ---------- O Grana no cantinho de toda tela ---------- */
// Dicas por tela (as de quem já tem conta). Cada uma abre a explicação do assunto ao toque.
var TIPS_BY_TAB = {
  dashboard: [{text: 'Quer ver para onde foi o dinheiro do mês? Está tudo em Relatórios.', topic: 'relatorios'}, {text: 'Calcule o seu salário líquido em “Previstas”: tem 13º e férias.', topic: 'salario'}],
  lancamentos: [{text: 'Dá para importar o extrato do banco: o OFX ou o CSV são os mais exatos.', topic: 'importar'}, {text: 'Escreva “gastei 30 no mercado” e o app entende.', topic: 'lancar'}, {text: 'Antes de uma compra grande, experimente a guia Simular.', topic: 'simular'}],
  cartoes: [{text: 'Com o fechamento e o vencimento, o app separa cada compra na fatura certa.', topic: 'cartoes'}, {text: 'Cadastre mais de um banco: o saldo de cada conta aparece aqui.', topic: 'contas'}],
  limites: [{text: 'Defina limites por categoria e o app avisa quando chegar perto.', topic: 'planejar'}],
  metas: [{text: 'Dá para juntar dinheiro sem valor final: crie uma meta sem alvo.', topic: 'metas'}],
  compromissos: [{text: 'Dívidas e quem te deve ficam aqui, com parcelas e histórico.', topic: 'dividas'}],
  conselhos: [{text: 'Os conselhos usam só os seus gastos, sem julgamento.', topic: 'conselhos'}],
  perfil: [{text: 'Aqui você faz backup e vê onde ficam os seus dados.', topic: 'dados'}],
  _: [{text: 'Ficou com dúvida sobre o app? Pergunte aqui.', topic: ''}]
};
var LANDING_TIPS = [{text: 'Quer saber o que o app faz? Pergunte aqui.', topic: ''}, {text: 'Dá para importar o extrato do banco, calcular o salário líquido e muito mais.', topic: 'importar'}];
var cornerEl = null, tipT = 0, hideT = 0, tipIdx = 0, greetedCorner = false;
// localStorage granaleve_grana = 'off' esconde o Grana do cantinho (testes); a pessoa escolhe em Perfil (prefs.cornerOff).
function cornerOff(){ var off = false; try { off = localStorage.getItem('granaleve_grana') === 'off'; } catch(e){} return off || !!getPrefs().cornerOff; }
function firstName(){ return State.session && State.session.name ? State.session.name.split(' ')[0] : ''; }
function tipsNow(){ return State.session ? (TIPS_BY_TAB[State.activeTab] || TIPS_BY_TAB._) : LANDING_TIPS; }
function modalOpenNow(){ var r = document.getElementById('modalRoot'); return (r && !r.hidden) || document.body.classList.contains('tut-open') || !!document.getElementById('splash'); }

function ensureCorner(){
  if (cornerEl) return cornerEl;
  cornerEl = document.createElement('div');
  cornerEl.id = 'granaCorner'; cornerEl.className = 'gr-corner'; cornerEl.hidden = true;
  cornerEl.innerHTML = '<div class="gr-corner-bubble" id="granaCornerBubble" role="status" hidden></div>' +
    '<div class="gr-corner-box"><button type="button" class="gr-corner-hide" data-gr-hide aria-label="Esconder o botão de dúvidas" title="Esconder">' + icon('x') + '</button>' +
    '<button type="button" class="gr-corner-btn" data-gr-corner aria-label="Tirar uma dúvida">' + mascotSvg('idle') + '</button></div>';
  document.body.appendChild(cornerEl);
  window.addEventListener('scroll', dodgeSoon, {passive: true});
  window.addEventListener('resize', dodgeSoon);
  return cornerEl;
}
// O Grana flutua por cima da tela: se parou em cima de algo que se toca (botão, link, campo), sobe um pouco até achar um espaço livre.
// Sem espaço por perto, sai de lado até a tela andar de novo.
var dodgeT = 0, LIFTS = [0, 64, 128, 192, 256];
function dodgeSoon(){ clearTimeout(dodgeT); dodgeT = setTimeout(dodge, 140); }
function dodge(){
  if (!cornerEl || cornerEl.hidden || modalOpenNow()) return;
  // Mede pelo lugar de origem (layout), sem o deslocamento que já estiver aplicado.
  var box = cornerEl.querySelector('.gr-corner-box'), w = box.offsetWidth, h = box.offsetHeight;
  var x1 = cornerEl.offsetLeft + cornerEl.offsetWidth - w, y1 = cornerEl.offsetTop + cornerEl.offsetHeight - h;
  function free(lift){
    return ![[.5, .5], [0, 0], [1, 0], [0, 1], [1, 1], [.5, 0], [.5, 1], [0, .5], [1, .5]].some(function(p){
      return document.elementsFromPoint(x1 + w * p[0], y1 - lift + h * p[1]).some(function(el){ return !cornerEl.contains(el) && !!el.closest('a, button, input, select, textarea, summary, label, [role=button], [data-id]'); });
    });
  }
  var lift = LIFTS.filter(free)[0], away = lift === undefined;
  cornerEl.style.setProperty('--lift-up', (away ? 0 : -lift) + 'px');
  cornerEl.classList.toggle('is-away', away);
  if (away) cornerEl.setAttribute('inert', ''); else cornerEl.removeAttribute('inert');
}
function bubble(text, topic, ms){
  var b = document.getElementById('granaCornerBubble'); if (!b || !cornerEl || cornerEl.hidden) return;
  b.innerHTML = '<span>' + escapeHtml(text) + '</span><button type="button" class="gr-corner-x" data-gr-bubble-close aria-label="Fechar a dica">' + icon('x') + '</button>';
  b.setAttribute('data-topic', topic || ''); b.hidden = false; b.classList.remove('gr-pop'); void b.offsetWidth; b.classList.add('gr-pop');
  setMood(cornerEl.querySelector('.gr-svg'), 'happy', 1500);
  clearTimeout(hideT);
  hideT = setTimeout(function(){ b.hidden = true; }, ms || 7500);
}
function stageInView(){
  var el = document.getElementById('lpStage'), r = el && el.getBoundingClientRect();
  return !!r && r.width > 0 && r.bottom > 80 && r.top < window.innerHeight - 80;
}
function scheduleTip(first){
  clearTimeout(tipT);
  tipT = setTimeout(function(){
    if (!State.session && stageInView()){ scheduleTip(true); return; }   // não cobre o celular animado da página inicial
    if (cornerEl && !cornerEl.hidden && !document.hidden && !modalOpenNow()){
      var list = tipsNow(), tip;
      if (!greetedCorner && State.session && firstName()){ greetedCorner = true; tip = {text: 'Oi, ' + firstName() + '! Ficou com dúvida? Pergunte aqui.', topic: ''}; }
      else tip = list[tipIdx++ % list.length];
      bubble(tip.text, tip.topic);
    }
    scheduleTip(false);
  }, first ? 4500 : 45000 + Math.random() * 30000);
}
// Mostra ou esconde o Grana do cantinho conforme a situação (página inicial, conta, preferência). Chamar quando algo disso mudar.
export function syncCorner(){
  var show = !cornerOff() && !!document.getElementById('viewApp');
  var landingBig = document.getElementById('meetGrana');
  if (!State.session && landingBig && landingBig._inView) show = false;   // na página inicial, o Grana grande já está à vista
  if (!show){ if (cornerEl){ cornerEl.hidden = true; var b0 = document.getElementById('granaCornerBubble'); if (b0) b0.hidden = true; } clearTimeout(tipT); return; }
  var first = !cornerEl || cornerEl.hidden;
  ensureCorner().hidden = false; dodgeSoon();
  if (first){ cornerEl.classList.remove('gr-enter'); void cornerEl.offsetWidth; cornerEl.classList.add('gr-enter'); scheduleTip(true); }
}
export function openGrana(topic){
  var svg = cornerEl && cornerEl.querySelector('.gr-svg'); setMood(svg, 'happy', 1800); jump(cornerEl && cornerEl.querySelector('.gr-corner-btn'));
  var b = document.getElementById('granaCornerBubble'); if (b) b.hidden = true;
  withPart('mascotChat', function(m){ m.openChatModal({topic: topic || '', member: !!State.session}); });
}
// Na página inicial o Grana do cantinho só aparece quando o grande sai da tela.
function watchLandingBig(){
  var big = document.getElementById('meetGrana');
  if (!big || typeof IntersectionObserver !== 'function') return;
  new IntersectionObserver(function(es){ big._inView = es[0].isIntersecting; syncCorner(); }, {threshold: 0.35}).observe(big);
}

/* ---------- cartão de novidades no Início ---------- */
export function renderNewsCard(){
  var el = document.getElementById('newsCard');
  if (!el) return;
  var rel = State.session ? newsCardRelease() : null;
  el.hidden = !rel;
  if (!rel){ el.innerHTML = ''; return; }
  el.innerHTML = '<button type="button" class="news-line" data-news-open>' + icon('bolt') + '<span>Novidades: ' + escapeHtml(rel.title) + '</span></button>' +
    '<button type="button" class="news-x" data-news-close aria-label="Fechar as novidades" title="Fechar">' + icon('x') + '</button>';
}

/* ---------- eventos (delegados no documento) ---------- */
export function wireMascot(){
  document.addEventListener('click', function(e){
    var t = e.target;
    var poke = t.closest('[data-gr-poke]');
    if (poke){
      setMood(poke.querySelector('.gr-svg'), 'happy', 1500); jump(poke);
      var field = document.querySelector('#meetGrana [data-gr-form] input'); if (field) field.focus();
      return;
    }
    if (t.closest('[data-gr-corner]')){ openGrana(''); return; }
    var bub = t.closest('#granaCornerBubble');
    if (bub){
      if (t.closest('[data-gr-bubble-close]')){ bub.hidden = true; return; }
      openGrana(bub.getAttribute('data-topic') || ''); return;
    }
    if (t.closest('[data-gr-hide]')){
      setPref('cornerOff', true); syncCorner(); toast('Botão de dúvidas escondido. Para mostrar de novo: Perfil → Preferências.'); return;
    }
    var chip = t.closest('[data-gr-chip]');
    if (chip){ var root = chip.closest('.gr-chat'); if (root) interact(root, {type: 'chip', value: chip.getAttribute('data-gr-chip')}); return; }
    if (t.closest('[data-news-close]')){ dismissNewsCard(); renderNewsCard(); return; }
    if (t.closest('[data-news-open]')){ dismissNewsCard(); renderNewsCard(); openWhatsNew(); return; }
    var go = t.closest('[data-gr-go]');
    if (go){ var scr = go.getAttribute('data-gr-go'); var modal = document.getElementById('modalRoot'); if (modal && !modal.hidden){ var x = modal.querySelector('[data-modal-close]'); if (x) x.click(); } showTab(scr); return; }
  });
  // O campo de pergunta não é um <form> (dentro do pop-up já existe um): Enter e o botão enviam.
  function send(box){
    var input = box.querySelector('input'), q = input.value.trim();
    if (!q) return;
    input.value = '';
    interact(box.closest('.gr-chat'), {type: 'ask', value: q});
  }
  document.addEventListener('keydown', function(e){
    if (e.key === 'Enter' && !e.isComposing && e.target.matches && e.target.matches('[data-gr-form] input')){ e.preventDefault(); send(e.target.closest('[data-gr-form]')); }
  });
  document.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-gr-send]'); if (b) send(b.closest('[data-gr-form]')); });
  // Primeira vez que a pessoa foca o campo: já baixa a conversa, para a resposta sair na hora.
  document.addEventListener('focusin', function(e){ if (e.target.closest && e.target.closest('[data-gr-form]')) withPart('mascotChat', function(){}); });
}
