/*
 * Anotações que chegam de fora (Siri e Telegram): o cartão “para conferir” no Início e as janelas que ligam cada uma em Conexões.
 * Nada vira lançamento sozinho: cada anotação abre como uma prévia no chat. O lado do servidor está em docs/conexoes.md.
 * Também aqui: os vencimentos em arquivo para a agenda do celular.
 */
import {SHORTCUT_URL, SUPABASE_URL, TELEGRAM_BOT} from '../config.js';
import {buildIcs, dueDates} from '../domain/agenda.js';
import {formatDateBr, todayKey} from '../domain/dates.js';
import {findById} from '../domain/util.js';
import {Store} from '../data/store.js';
import {getPrefs, setPref} from '../data/session.js';
import {openQuickEntry} from './chat.js';
import {escapeHtml, qsa, saveFile, toast} from './dom.js';
import {toneIcon} from './icons.js';
import {renderConnections} from './learn-tab.js';
import {confirmAction, openModal} from './modal.js';
import {State} from './state.js';

var notes = [], loadedAt = 0, GAP = 30000, FROM = {siri: 'pela Siri', telegram: 'pelo Telegram'};

/* ---------- Anotações para conferir ---------- */
// Busca o que chegou. Nunca atrapalha o app: sem internet ou sem a atualização do banco, não mostra nada.
export async function loadInbox(force){
  if (!Store.inboxList || !State.session || (!force && Date.now() - loadedAt < GAP)) return;
  loadedAt = Date.now();
  try {
    var done = getPrefs().inboxDone || [], rows = await Store.inboxList();
    notes = rows.filter(function(n){ return done.indexOf(n.id) < 0; });
    // Conferidas enquanto a internet falhava: saem do servidor agora.
    if (done.length){ await Store.inboxRemove(done); setPref('inboxDone', null); }
  } catch(e){ /* tenta de novo na próxima vez */ }
  renderInboxCard();
}
export function renderInboxCard(){
  var el = document.getElementById('inboxCard'), n = State.session ? notes.length : 0;
  el.hidden = !n;
  if (!n){ el.innerHTML = ''; return; }
  var from = Object.keys(FROM).filter(function(s){ return notes.some(function(x){ return x.source === s; }); }).map(function(s){ return FROM[s]; }).join(' e ');
  el.innerHTML = toneIcon('note') + '<div><strong>' + (n === 1 ? '1 anotação para conferir' : n + ' anotações para conferir') + '</strong><small>' + (n === 1 ? 'Chegou ' : 'Chegaram ') + from + '.</small></div>' +
    '<button type="button" class="btn btn-primary btn-sm" data-inbox-open>Conferir</button>';
}
export function clearInbox(){ notes = []; loadedAt = 0; renderInboxCard(); }
function settled(note){
  notes = notes.filter(function(x){ return x.id !== note.id; });
  renderInboxCard();
  Store.inboxRemove([note.id]).catch(function(){ setPref('inboxDone', (getPrefs().inboxDone || []).concat(note.id)); });
}
var PER_TIME = 10;
function openInbox(){
  var list = notes.slice(0, PER_TIME);
  openQuickEntry(false, {title: 'Conferir anotações', lead: (notes.length > PER_TIME ? 'Estas são as ' + PER_TIME + ' primeiras de ' + notes.length + '. ' : '') + 'Confira cada uma e toque em “Salvar” ou “Descartar”.',
    notes: list.map(function(n){ return {id: n.id, text: n.body, date: todayKey(new Date(n.created_at))}; }), done: settled});
}

/* ---------- Ligar em Conexões ---------- */
// State.links: undefined = ainda não sabemos; null = o servidor ainda não tem; senão {siri, siri_used, telegram} (data ou null).
export async function refreshLinks(){
  if (!Store.inboxStatus || !State.session) return;
  try { State.links = await Store.inboxStatus(); } catch(e){ return; }
  renderConnections();
}
function copyField(label, value){
  return '<div class="copy-row"><span><small>' + label + '</small><code>' + escapeHtml(value) + '</code></span><button type="button" class="btn btn-ghost btn-sm" data-copy="' + escapeHtml(value) + '">Copiar</button></div>';
}
function wireCopy(modal){
  qsa('[data-copy]', modal).forEach(function(b){ b.addEventListener('click', function(){
    var no = function(){ toast('Não foi possível copiar. Segure o dedo sobre o texto e copie.'); };
    if (!navigator.clipboard) return no();
    navigator.clipboard.writeText(b.getAttribute('data-copy')).then(function(){ b.textContent = 'Copiado'; setTimeout(function(){ b.textContent = 'Copiar'; }, 1800); }, no);
  }); });
}
async function connectSiri(){
  if (State.links && State.links.siri && !(await confirmAction({title: 'Criar outra chave?', message: 'O atalho que você já tem para de funcionar até receber a chave nova.', confirmLabel: 'Criar outra', danger: false}))) return;
  var key;
  try { key = await Store.inboxKeyCreate(); } catch(e){ toast(e.userMessage || 'Não foi possível criar a chave agora.'); return; }
  refreshLinks();
  var ready = !!SHORTCUT_URL, url = SUPABASE_URL + '/functions/v1/inbox';
  await openModal({title: 'Anotar pela Siri', submitLabel: null, cancelLabel: 'Pronto', body:
    '<p>Faça no iPhone, uma vez só. Depois é dizer “E aí Siri, anotar gasto”.</p>' +
    (ready ? '<ol class="howto-list"><li><a href="' + escapeHtml(SHORTCUT_URL) + '" target="_blank" rel="noopener">Adicionar o atalho pronto</a>.</li><li>Quando ele pedir a chave, cole esta:</li></ol>' + copyField('Sua chave', key)
      : '<ol class="howto-list"><li>Abra o app <strong>Atalhos</strong>, toque em + e dê o nome <strong>Anotar gasto</strong>.</li>' +
        '<li>Adicione a ação <strong>Ditar Texto</strong>.</li>' +
        '<li>Adicione <strong>Obter Conteúdo de URL</strong> e cole o endereço:' + copyField('Endereço', url) + '</li>' +
        '<li>Nela, toque em Mostrar Mais e escolha o método <strong>POST</strong>. Em Cabeçalhos, adicione:' + copyField('Chave', 'Authorization') + copyField('Texto', 'Bearer ' + key) + '</li>' +
        '<li>Em Corpo da Solicitação, deixe <strong>JSON</strong> e adicione um campo de texto com a chave <strong>texto</strong> e o valor <strong>Texto Ditado</strong>.</li>' +
        '<li>Adicione <strong>Falar Texto</strong> com o resultado: a Siri confirma que anotou.</li></ol>') +
    '<p class="field-hint">A chave aparece só agora e só serve para deixar anotações: com ela ninguém vê os seus dados. Não mande para outras pessoas.</p>', onOpen: wireCopy});
}
async function connectTelegram(){
  var code;
  try { code = await Store.telegramCode(); } catch(e){ toast(e.userMessage || 'Não foi possível criar o link agora.'); return; }
  await openModal({title: 'Ligar o Telegram', submitLabel: null, cancelLabel: 'Pronto', body:
    '<p>Abra a conversa com o robô e toque em <strong>Começar</strong>. Depois é só mandar “gastei 30 no mercado”.</p>' +
    '<p><a class="btn btn-primary" href="https://t.me/' + encodeURIComponent(TELEGRAM_BOT) + '?start=' + code + '" target="_blank" rel="noopener">Abrir o Telegram</a></p>' +
    '<p class="field-hint">O link vale por 10 minutos e uma vez só. As mensagens passam pelo Telegram: não mande senhas nem dados de cartão.</p>'});
  refreshLinks();
}
async function disconnect(kind){
  var siri = kind === 'siri';
  if (!(await confirmAction({title: siri ? 'Desligar a Siri?' : 'Desligar o Telegram?', message: 'O que você ' + (siri ? 'ditar' : 'mandar') + ' não chega mais aqui. O que já chegou continua.', confirmLabel: 'Desligar'}))) return;
  try { await (siri ? Store.inboxKeyRevoke() : Store.telegramUnlink()); } catch(e){ toast(e.userMessage || 'Não foi possível desligar agora.'); return; }
  toast(siri ? 'Siri desligada.' : 'Telegram desligado.');
  refreshLinks();
}

/* ---------- Vencimentos na agenda ---------- */
async function saveAgenda(){
  var list = dueDates({today: todayKey(), months: 3, cards: State.cards, transactions: State.transactions, bills: State.bills, paidOk: function(b, paid){ return !!findById(State.transactions, paid.txId); }});
  if (!list.length){ toast('Nenhum vencimento nos próximos 3 meses. Cadastre cartões ou contas fixas.'); return; }
  await saveFile('vencimentos-grana-leve.ics', buildIcs(list, new Date()), 'text/calendar;charset=utf-8');
  toast(list.length + (list.length === 1 ? ' vencimento, até ' : ' vencimentos, até ') + formatDateBr(list[list.length - 1].date) + '. Abra o arquivo para pôr na agenda.');
}

// Botões das linhas de Conexões. Devolve true quando tratou.
export function inboxAction(act){
  var run = {siri: connectSiri, 'siri-off': function(){ return disconnect('siri'); }, telegram: connectTelegram, 'telegram-off': function(){ return disconnect('telegram'); }, agenda: saveAgenda}[act];
  if (run) run();
  return !!run;
}
export function wireInbox(){
  document.getElementById('inboxCard').addEventListener('click', function(e){ if (e.target.closest('[data-inbox-open]')) openInbox(); });
  document.addEventListener('visibilitychange', function(){ if (!document.hidden) loadInbox(); });
}
