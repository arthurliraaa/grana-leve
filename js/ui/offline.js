/*
 * Conta online sem internet: o aviso fixo no topo e o envio do que ficou guardado (a fila está em js/data/outbox.js).
 * Parte da interface separada do app.js (veja o comentário no topo do app.js).
 */
import {Store} from '../data/store.js';
import {escapeHtml, toast} from './dom.js';
import {confirmAction} from './modal.js';
import {loadAllData, renderAll} from './shell.js';
import {State} from './state.js';

var RETRY = 20000, refused = '', timer = 0;

function pending(){ return Store.pendingWrites && State.session ? Store.pendingWrites() : 0; }
function countText(n){ return n === 1 ? '1 alteração' : n + ' alterações'; }
function btn(act, label){ return ' <button type="button" class="linklike" data-sync="' + act + '">' + label + '</button>'; }

// Quatro situações: sem internet, o servidor recusou um item, ainda há o que enviar, ou a tela mostra a última cópia do aparelho.
export function syncOnlineState(){
  var bar = document.getElementById('offlineBar'), online = Store.mode === 'supabase', off = online && navigator.onLine === false, n = online ? pending() : 0, html = '';
  if (off && !State.session) html = '<strong>Sem internet.</strong> Dá para entrar na conta quando a conexão voltar.';
  else if (off) html = '<strong>Sem internet.</strong> Pode anotar: fica guardado neste aparelho e vai para a sua conta quando a conexão voltar.' + (n ? ' <span class="tabular">' + countText(n) + ' esperando.</span>' : '');
  else if (n && refused) html = '<strong>' + countText(n) + ' sem enviar.</strong> ' + escapeHtml(refused) + btn('retry', 'Tentar de novo') + ' ·' + btn('drop', 'Descartar a primeira');
  else if (n) html = '<strong>' + countText(n) + ' esperando para enviar.</strong>' + btn('retry', 'Enviar agora');
  else if (online && State.session && Store.stale && Store.stale()) html = '<strong>A conexão não respondeu.</strong> Esta é a última cópia guardada neste aparelho.' + btn('retry', 'Atualizar');
  bar.hidden = !html;
  bar.querySelector('span').innerHTML = html;
  document.body.classList.toggle('is-offline', !!html);
  clearTimeout(timer);
  if (n && !off && !refused) timer = setTimeout(function(){ syncNow(true); }, RETRY);
}

// Envia o que está guardado e busca os dados de novo. quiet: sem aviso quando não havia nada para enviar.
export async function syncNow(quiet){
  if (Store.mode !== 'supabase' || !State.session || navigator.onLine === false) return syncOnlineState();
  var r = await Store.flush();
  refused = r.error || '';
  if (!r.left || r.sent){
    try {
      await loadAllData(); renderAll();
      if (r.sent && !r.left) toast('Pronto: ' + countText(r.sent) + (r.sent === 1 ? ' enviada' : ' enviadas') + ' para a sua conta.');
      else if (!quiet) toast('Conexão de volta. Seus dados foram atualizados.');
    } catch(e){ /* tenta de novo no próximo evento */ }
  }
  syncOnlineState();
}

// Ao sair da conta com algo por enviar: nada se perde, só avisa onde ficou.
export function warnPendingOnExit(){
  var n = pending();
  if (n) toast(countText(n) + (n === 1 ? ' ainda não foi enviada' : ' ainda não foram enviadas') + ': fica neste aparelho e segue quando você entrar de novo.');
}

export function wireConnectionState(){
  // Qualquer falha de rede que escapar vira um aviso, em vez de travar a tela em silêncio.
  window.addEventListener('unhandledrejection', function(e){
    if (Store.mode !== 'supabase') return;
    e.preventDefault();
    toast((e.reason && e.reason.userMessage) || 'Não foi possível falar com o servidor. Verifique a internet e tente de novo.');
  });
  window.addEventListener('offline', syncOnlineState);
  window.addEventListener('online', function(){ syncOnlineState(); syncNow(); });
  document.addEventListener('visibilitychange', function(){ if (!document.hidden && pending() && !refused) syncNow(true); });
  document.getElementById('offlineBar').addEventListener('click', async function(e){
    var b = e.target.closest('[data-sync]');
    if (!b) return;
    if (b.getAttribute('data-sync') === 'drop'){
      if (!(await confirmAction({title: 'Descartar a alteração?', message: 'A primeira alteração da fila não será enviada e deixa de valer. As outras continuam.', confirmLabel: 'Descartar', danger: true}))) return;
      Store.dropFirst();
    }
    refused = '';
    await syncNow();
  });
}
