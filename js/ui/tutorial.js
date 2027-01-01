/*
 * Tutorial de primeiro uso: passo a passo com destaque na tela. Quem quiser pula (botão ou Esc) ou vai
 * seguindo (Próximo / Voltar). Abre sozinho só em conta vazia, uma vez; depois, em “Perfil e conta”,
 * no “Mais” do celular e na janela de ajuda. localStorage granaleve_tutorial = 'off' desliga (testes).
 */
import {qsa} from './dom.js';
import {getPrefs, setPref} from '../data/session.js';
import {State} from './state.js';
import {showTab, withPart} from './shell.js';

var TUTORIAL_KEY = 'granaleve_tutorial';
function isMobile(){ return window.matchMedia('(max-width: 899px)').matches; }
function visible(el){ if (!el) return null; var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? el : null; }
function pick(){ for (var i = 0; i < arguments.length; i++){ var el = visible(document.querySelector(arguments[i])); if (el) return el; } return null; }

// target: função que devolve o elemento a destacar (ou null: cartão no centro).
export var TUTORIAL_STEPS = [
  {title: 'Bem-vindo(a) ao Grana Leve!', text: 'Em cerca de um minuto, mostramos o que mais importa: lançar gastos, bancos e cartões, salário, extrato e avisos. No fim, você configura o essencial em poucos passos. Pode pular quando quiser.', target: function(){ return null; }},
  {title: 'Seu mês de relance', text: 'O painel verde mostra quanto você tem nas contas e quanto fica livre depois do que ainda vai pagar. O olho, no topo, esconde os valores quando tiver gente por perto.', target: function(){ return pick('#sumCard1', '#summaryCards'); }, tab: 'dashboard'},
  {title: 'Gastos e próximos pagamentos', text: 'Aqui você vê para onde foi o dinheiro do mês. Logo depois vêm os próximos pagamentos: faturas e contas, na ordem em que vencem. Os gráficos e a comparação entre meses ficam em Relatórios.', target: function(){ return pick('#sumCard2', '#sumCard3', '#summaryCards'); }, tab: 'dashboard'},
  {title: 'Lançar um gasto ou ganho', text: function(){ return (isMobile() ? 'O botão + abre' : '“Novo lançamento”, no alto do menu, abre') + ' o lançamento em qualquer tela: digite o valor, diga o que foi e salve. Se preferir, toque em “Escrever” e mande “gastei 30 no mercado”: você confere antes de salvar. Pagou por outra pessoa ou dividiu? Marque em “Mais opções”: só a sua parte conta como gasto seu.'; }, target: function(){ return pick('#fabAdd'); }},
  {title: 'Bancos e cartões', text: 'Em Contas e cartões, cadastre cada banco: o saldo da conta e, nos cartões, o limite e os dias de fechamento e vencimento. Daí o app monta as faturas sozinho e mostra quanto sobra depois de pagá-las.', target: function(){ return isMobile() ? pick('#bottomnav [data-tab="cartoes"]') : pick('.sidenav [data-tab="cartoes"]'); }},
  {title: 'Seu salário', text: 'Em “Previstas”, no Extrato, a calculadora estima o líquido (INSS, imposto, descontos, horas extras, 13º e férias) e aceita mais de um emprego. No dia do pagamento, o Início pergunta “já caiu?”. O 13º tem botão próprio.', target: function(){ return pick('#forecastToggle', '#segbtn-lanc'); }, tab: 'lancamentos'},
  {title: 'Importar o extrato do banco', text: 'No Extrato, o menu ⋯ tem “Importar extrato”, que lê o arquivo do banco: o OFX ou o CSV dão a leitura mais exata, e o PDF também funciona. Você confere tudo antes de importar e o app evita lançar duas vezes.', target: function(){ return pick('.tx-menu > summary', '#segbtn-lanc'); }, tab: 'lancamentos'},
  {title: 'Planejar e guardar', text: function(){ return (isMobile() ? 'Em “Mais” ficam' : 'No menu ficam') + ' Contas fixas (entram sozinhas no dia), Orçamento (quanto quer gastar por categoria), Metas, Compromissos (o que você deve e quem te deve) e Simular compra, para ver se cabe antes de comprar.'; },
    target: function(){ return isMobile() ? pick('#moreBtn') : pick('.sidenav [data-tab="limites"]'); }},
  {title: 'Avisos e novidades', text: 'O sino mostra os avisos que chegaram e as novidades do app. Em Perfil você escolhe o que avisar (fatura, conta fixa, salário, vale), com quantos dias de antecedência e a que horas, e ainda programa os seus.', target: function(){ return pick('#noticesBtn'); }, tab: 'dashboard'},
  {title: 'Dúvidas e sugestões', text: function(){ return (isMobile() ? 'O Grana, no cantinho da tela e em “Mais”,' : 'O Grana, aqui no menu e no cantinho da tela,') + ' tira dúvidas sobre o app; a conversa fica no seu aparelho. Para pedir ajuda ou sugerir algo, use “Ajuda”. O tutorial pode ser revisto em “Perfil e conta”.'; },
    target: function(){ return isMobile() ? pick('#moreBtn') : pick('.side-ask', '.help-cta'); }},
  {title: 'Tudo pronto!', text: 'Falta só configurar o essencial: seus bancos e cartões, o salário (se tiver) e algumas coisas úteis. Leva poucos minutos e você pula o que não tiver. Dá para refazer em Perfil.', target: function(){ return null; }, last: true}
];

var root = null;
// Abre o tutorial. Devolve uma promessa que termina quando a pessoa conclui ou pula.
export function startTutorial(){
  if (root) return Promise.resolve();
  return new Promise(function(resolve){
    var i = 0, prevFocus = document.activeElement, stepsEls = {};
    root = document.createElement('div');
    root.className = 'tut-root';
    root.innerHTML = '<div class="tut-block"></div><div class="tut-spot" hidden></div>' +
      '<div class="tut-card" role="dialog" aria-modal="true" aria-labelledby="tutTitle" aria-describedby="tutText">' +
        '<p class="tut-count" id="tutCount"></p><h3 id="tutTitle"></h3><p id="tutText"></p>' +
        '<div class="tut-dots" aria-hidden="true"></div>' +
        '<div class="tut-actions"><button type="button" class="btn btn-ghost btn-sm" data-tut="skip">Pular tutorial</button>' +
          '<span class="tut-nav"><button type="button" class="btn btn-ghost btn-sm" data-tut="back">Voltar</button>' +
          '<button type="button" class="btn btn-primary btn-sm" data-tut="next">Próximo</button></span></div></div>';
    document.body.appendChild(root);
    document.body.classList.add('tut-open');
    var behind = qsa('body > *').filter(function(el){ return el !== root && !el.hasAttribute('inert') && el.id !== 'toastWrap'; });
    behind.forEach(function(el){ el.setAttribute('inert', ''); });
    var spot = root.querySelector('.tut-spot'), card = root.querySelector('.tut-card');
    stepsEls.dots = root.querySelector('.tut-dots');
    stepsEls.dots.innerHTML = TUTORIAL_STEPS.map(function(){ return '<i></i>'; }).join('');

    function end(finishAction){
      document.removeEventListener('keydown', onKey);
      clearInterval(follow);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      behind.forEach(function(el){ el.removeAttribute('inert'); });
      document.body.classList.remove('tut-open');
      root.remove(); root = null;
      setPref('tutorialDone', true);
      if (prevFocus && prevFocus.focus && document.contains(prevFocus)) prevFocus.focus();
      if (finishAction === 'start'){ setTimeout(function(){ withPart('setup', function(m){ m.openSetup(); }); }, 200); }
      resolve(finishAction || 'done');
    }
    function stepOf(){ return TUTORIAL_STEPS[i]; }
    function text(v){ return typeof v === 'function' ? v() : v; }
    function place(){
      if (!root) return;
      var s = stepOf(), el = s.target ? s.target() : null, vw = window.innerWidth, vh = window.innerHeight, pad = 8;
      if (!el){
        spot.hidden = true;
        card.style.left = Math.max(12, (vw - card.offsetWidth) / 2) + 'px';
        card.style.top = Math.max(12, (vh - card.offsetHeight) / 2) + 'px';
        return;
      }
      var r = el.getBoundingClientRect(), room = vh - card.offsetHeight - 2 * pad - 24 - Math.max(0, r.top);
      // No celular, parte alta demais: destaca só o começo dela, para o cartão não cobrir.
      if (isMobile() && r.height > 200 && r.height > room) r = {left: r.left, right: r.right, width: r.width, top: r.top, height: Math.max(120, room), bottom: r.top + Math.max(120, room)};
      spot.hidden = false;
      spot.style.left = (r.left - pad) + 'px'; spot.style.top = (r.top - pad) + 'px';
      spot.style.width = (r.width + 2 * pad) + 'px'; spot.style.height = (r.height + 2 * pad) + 'px';
      var cw = card.offsetWidth, ch = card.offsetHeight, left, top;
      if (isMobile()){
        left = Math.max(12, (vw - cw) / 2);
        // Em cima do destaque se ele está na metade de baixo; senão embaixo.
        top = r.top + r.height / 2 > vh / 2 ? Math.max(12, r.top - pad - ch - 12) : Math.min(vh - ch - 12, r.bottom + pad + 12);
      } else {
        left = Math.min(Math.max(12, r.left + r.width / 2 - cw / 2), vw - cw - 12);
        top = r.bottom + pad + 14;
        if (top + ch > vh - 12){ top = r.top - pad - ch - 14; }
        if (top < 12){ top = Math.min(Math.max(12, r.top), vh - ch - 12); left = Math.min(r.right + pad + 14, vw - cw - 12); }
      }
      card.style.left = left + 'px'; card.style.top = top + 'px';
    }
    function show(){
      var s = stepOf();
      if (s.tab && State.activeTab !== s.tab) showTab(s.tab);
      root.querySelector('#tutCount').textContent = 'Passo ' + (i + 1) + ' de ' + TUTORIAL_STEPS.length;
      root.querySelector('#tutTitle').textContent = s.title;
      root.querySelector('#tutText').textContent = text(s.text);
      qsa('i', stepsEls.dots).forEach(function(d, n){ d.className = n === i ? 'on' : n < i ? 'done' : ''; });
      var back = root.querySelector('[data-tut="back"]'), next = root.querySelector('[data-tut="next"]'), skip = root.querySelector('[data-tut="skip"]');
      back.hidden = i === 0;
      next.textContent = s.last ? 'Configurar agora' : i === 0 ? 'Começar' : 'Próximo';
      next.setAttribute('data-tut', s.last ? 'start' : 'next');
      skip.textContent = s.last ? 'Concluir' : 'Pular tutorial';
      skip.setAttribute('data-tut', s.last ? 'done' : 'skip');
      var el = s.target ? s.target() : null;
      if (el && el.scrollIntoView){
        var tall = isMobile() && el.offsetHeight > window.innerHeight * .45;
        el.scrollIntoView({block: tall ? 'start' : 'center', behavior: 'instant'});
        if (tall) window.scrollBy({top: -76, behavior: 'instant'});   // folga do topo fixo
      }
      place();
      next.focus();
    }
    function go(n){ i = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, n)); show(); }
    function onKey(e){
      if (e.key === 'Escape'){ e.preventDefault(); end('skip'); }
      else if (e.key === 'ArrowRight'){ if (i < TUTORIAL_STEPS.length - 1) go(i + 1); }
      else if (e.key === 'ArrowLeft'){ go(i - 1); }
      else if (e.key === 'Tab'){
        // O foco fica dentro do cartão do tutorial.
        var btns = qsa('button:not([hidden])', card), first = btns[0], last = btns[btns.length - 1];
        if (e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
      }
    }
    root.addEventListener('click', function(e){
      var b = e.target.closest('[data-tut]'); if (!b) return;
      var a = b.getAttribute('data-tut');
      if (a === 'next') go(i + 1);
      else if (a === 'back') go(i - 1);
      else if (a === 'skip' || a === 'done') end(a);
      else if (a === 'start') end('start');
    });
    document.addEventListener('keydown', onKey);
    // A tela pode mudar por baixo (dados carregando, avisos): o destaque acompanha.
    var follow = setInterval(place, 250);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    show();
  });
}
// Abre sozinho só para conta nova e vazia, uma vez. Devolve true se abriu.
export function maybeTutorial(){
  var off = false;
  try { off = localStorage.getItem(TUTORIAL_KEY) === 'off'; } catch(e){}
  if (off || getPrefs().tutorialDone) return null;
  if (State.transactions.length || State.accounts.length || State.cards.length) return null;
  return startTutorial();
}
