/*
 * Aprenda e Conexões.
 * Parte da interface separada do app.js (veja o comentário no topo do app.js).
 */

import {TELEGRAM_BOT} from '../config.js';
import {getPrefs} from '../data/session.js';
import {Store} from '../data/store.js';
import {escapeHtml, icon} from './dom.js';

import {bubble} from './chat.js';
import {HOW_TO_AREAS, HOW_TO_STEPS, HOW_TO_TIPS, OPEN_FINANCE_BANKS, TIPS, TIPS_GROW} from './constants.js';
import {toneIcon} from './icons.js';
import {routeOf} from './shell.js';
import {isStandalone} from './pwa.js';
import {State} from './state.js';

/* ---------- Aprenda ---------- */
// Dicas editadas no painel de administração substituem as padrão. kind: 'tip' (organizar) ou 'tip_grow' (fazer render).
export function tipsOf(kind){
  var edited = State.content || [];
  if (!edited.length) return kind === 'tip' ? TIPS : TIPS_GROW;
  return edited.filter(function(c){ return c.kind === kind; }).map(function(c){ return c.data; });
}
// Lista de dicas: assunto e título à vista; o texto abre ao tocar.
export function tipListHtml(list){
  return '<div class="tip-list">' + list.map(function(t){
    return '<details class="tip-card"><summary><span class="tip-name"><h4>' + escapeHtml(t.title) + '</h4>' + (t.tag ? '<span class="tip-tag">' + escapeHtml(t.tag) + '</span>' : '') + '</span>' + icon('chevron-right') + '</summary><p>' + escapeHtml(t.text) + '</p></details>';
  }).join('') + '</div>';
}
export function renderLearn(){
  var html = '<div class="stack c7">' +
      '<section class="card learn-section"><div class="card-head"><h3>Organizar o dinheiro</h3></div>' + tipListHtml(tipsOf('tip')) + '</section>' +
      '<section class="card learn-section"><div class="card-head"><h3>Fazer o dinheiro render</h3></div>' + tipListHtml(tipsOf('tip_grow')) +
        '<p class="disclaimer">Conteúdo educativo. Não é recomendação de investimento. Valores e taxas são exemplos e mudam com o tempo.</p></section></div>' +
    '<section class="card c5 learn-section" id="howTo"><div class="card-head"><h3>Como usar o Grana Leve</h3></div>' + howToHtml(true) + '</section>';
  var wrap = document.getElementById('learnWrap');
  if (wrap._html !== html){ wrap._html = html; wrap.innerHTML = html; }   // sem mudança, o que está aberto continua aberto
}

// Guia "Como usar": primeiros passos numerados, o que tem em cada área e dicas. links: atalhos
// "Ir para…" (só dentro do app; no rodapé, sem conta aberta, eles não teriam para onde ir).
export function howToHtml(links){
  return '<h4 class="howto-h">Primeiros passos</h4><ol class="howto-steps">' + HOW_TO_STEPS.map(function(h){
      return '<li><strong>' + escapeHtml(h[0]) + '</strong><span>' + escapeHtml(h[1]) + '</span>' +
        (links ? '<a class="more-link" href="#/' + routeOf(h[2]) + '" data-go="' + h[2] + '">Ir para ' + escapeHtml(TAB_NAMES[h[2]]) + icon('chevron-right') + '</a>' : '') + '</li>';
    }).join('') + '</ol>' +
    '<details class="howto-more"><summary>O que tem em cada área' + icon('chevron-right') + '</summary><div class="howto-areas">' + HOW_TO_AREAS.map(function(a){
      return '<div class="howto-area">' + icon(a[1]) + '<div><strong>' + escapeHtml(a[0]) + '</strong><p>' + escapeHtml(a[2]) + '</p></div></div>';
    }).join('') + '</div></details>' +
    '<details class="howto-more"><summary>Dicas rápidas' + icon('chevron-right') + '</summary><ul class="howto-list">' + HOW_TO_TIPS.map(function(t){ return '<li>' + escapeHtml(t) + '</li>'; }).join('') + '</ul></details>';
}
var TAB_NAMES = {cartoes: 'Contas e cartões', lancamentos: 'Extrato', fixas: 'Contas fixas', limites: 'Orçamento', dashboard: 'Início'};

/* ---------- Conexões ---------- */
// O que já funciona vem primeiro, cada linha com o botão que leva lá; o que ainda não existe fica em outro cartão.
export function renderConnections(){
  var opt = getPrefs().waOptin, installed = isStandalone();
  function row(ic, title, text, side, extra){
    return '<li class="conn-row">' + toneIcon(ic) + '<div class="conn-main"><h4>' + title + '</h4><p>' + text + '</p></div>' + side + (extra || '') + '</li>';
  }
  function btn(act, label, main){ return '<button class="btn ' + (main ? 'btn-primary' : 'btn-ghost') + ' btn-sm" type="button" data-conn="' + act + '">' + label + '</button>'; }
  function more(label, body){ return '<details class="conn-more"><summary>' + label + icon('chevron-right') + '</summary><div>' + body + '</div></details>'; }
  var soon = '<span class="pill">Em breve</span>', links = State.links, local = Store.mode !== 'supabase';
  // Siri e Telegram: só viram botão quando o servidor já tem a parte dele (State.links, js/ui/inbox.js).
  function outside(ic, id, title, text){
    var ok = links && (id !== 'telegram' || TELEGRAM_BOT), on = ok && links[id];
    return {on: !!ok, html: row(ic, title, text, ok ? btn(id, on ? (id === 'siri' ? 'Trocar a chave' : 'Ligar de novo') : 'Ligar', !on) : local ? '<span class="pill">Com conta online</span>' : soon,
      on ? '<p class="field-hint conn-foot"><span class="status-pill good">Ligado</span> <button type="button" class="linklike" data-conn="' + id + '-off">Desligar</button></p>' : '')};
  }
  var siri = outside('mic', 'siri', 'Siri no iPhone', 'Diga “E aí Siri, anotar gasto” e fale. A anotação espera aqui até você conferir.'),
    tele = outside('send', 'telegram', 'Telegram', 'Mande “gastei 30 no mercado” para o robô. A anotação espera aqui até você conferir.');
  var html =
    '<section class="card" aria-labelledby="connNow"><div class="card-head"><h3 id="connNow">Funciona hoje</h3></div><ul class="conn-list">' +
      row('phone', 'App no celular', installed ? 'O Grana Leve já está instalado neste aparelho.' : 'Instale na tela inicial: abre como um aplicativo e anota até sem internet.',
        installed ? '<span class="status-pill good">Instalado</span>' : State.installPrompt ? btn('install', 'Instalar agora', true) : '',
        installed || State.installPrompt ? '' : more('Como instalar', '<ul class="howto-list"><li><strong>Android (Chrome):</strong> menu ⋮ e depois “Instalar app” ou “Adicionar à tela inicial”.</li><li><strong>iPhone (Safari):</strong> botão Compartilhar e depois “Adicionar à Tela de Início”.</li></ul>')) +
      row('upload', 'Extrato do banco em arquivo', 'OFX, CSV ou PDF. Você confere tudo antes de importar.', btn('import', 'Importar extrato')) +
      row('share', 'Compartilhar com o Grana Leve', 'No Android, com o app instalado: no app do banco, toque em Compartilhar e escolha o Grana Leve. Vale para o extrato em arquivo e para o texto da compra.', '') +
      (siri.on ? siri.html : '') + (tele.on ? tele.html : '') +
      row('calendar', 'Vencimentos na agenda', 'Faturas e contas fixas dos próximos 3 meses, com aviso na véspera e sem valores. Baixe de novo para atualizar.', btn('agenda', 'Baixar vencimentos')) +
      row('target', 'Meta no Google Agenda', 'Crie o lembrete de uma meta na sua agenda. Na meta, preencha “Me avise em” ou o prazo e toque em “Lembrete no Google Agenda”.', btn('metas', 'Ir para Metas')) +
      row('bell', 'Avisos no celular', 'Fatura, conta fixa, salário e os lembretes que você programar.', btn('avisos', 'Escolher avisos')) +
      row('chat', 'Anotar escrevendo', 'Mande “gastei 30 no mercado” no chat do app, digitando ou falando no microfone do teclado.', btn('chat', 'Abrir o chat')) +
    '</ul></section>' +
    '<section class="card" aria-labelledby="connSoon"><div class="card-head"><h3 id="connSoon">Ainda não funciona</h3></div><ul class="conn-list">' +
      (siri.on ? '' : siri.html) + (tele.on ? '' : tele.html) +
      row('chat', 'WhatsApp', 'A ideia é anotar gastos mandando mensagem para o Grana Leve, do jeito que você fala.', soon,
        more('Ver um exemplo', '<div class="phone-mock" aria-hidden="true">' + bubble('me', 'gastei 25 no almoço no vale') +
            bubble('bot', 'Anotei: <strong>Gasto de R$ 25,00</strong> em Alimentação · Vale') + bubble('bot', 'Lembrete: faltam R$ 750,00 para a meta “Viagem”.') + '</div>') +
        (opt ? '<p class="field-hint conn-foot">Interesse anotado para ' + escapeHtml(opt.phone) + '. O número fica guardado só neste aparelho. <button type="button" class="linklike" data-conn="wa-remove">Remover</button></p>' :
          '<form id="waOptinForm" class="conn-form conn-foot"><input class="select-sm" name="phone" type="tel" maxlength="20" placeholder="Seu WhatsApp, com DDD" aria-label="Seu número de WhatsApp"><button class="btn btn-ghost btn-sm" type="submit">Tenho interesse</button></form>')) +
      row('bank', 'Open Finance', 'A ideia é trazer extratos e faturas direto do banco, já com categoria, sem digitar nada.', soon,
        more('Como vai funcionar', '<ol class="howto-list"><li>Escolha o seu banco.</li><li>Autorize no app do banco: você decide o que compartilhar e por quanto tempo.</li><li>Os lançamentos aparecem aqui sozinhos.</li></ol>' +
          '<p>Bancos previstos: ' + OPEN_FINANCE_BANKS.map(escapeHtml).join(', ') + '.</p>') +
        '<p class="field-hint conn-foot">' + icon('lock') + '<span>O Open Finance é regulado pelo Banco Central. O Grana Leve nunca vai pedir a senha do seu banco.</span></p>') +
    '</ul></section>';
  var wrap = document.getElementById('connWrap');
  if (wrap._html !== html){ wrap._html = html; wrap.innerHTML = html; }
}
