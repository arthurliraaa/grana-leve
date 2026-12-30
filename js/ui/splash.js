/*
 * Tela de carregamento do Grana Leve: três moedas caem no balão, como os pontinhos de quem digita, e viram a folha da marca. A linha de progresso só surge se demorar. Aparece quando a página abre (o HTML já traz uma
 * pronta em #splash, para pintar antes de qualquer JavaScript) e rapidinho quando a pessoa entra na conta (enquanto os dados
 * carregam). Some com um esmaecer suave. Para quem pede menos movimento ela nem aparece (CSS) e some na hora.
 * Trava de segurança no CSS: se o JavaScript falhar, ela se esconde sozinha em 15 s.
 */
import {BALLOON, LEAF} from './mascot-art.js';

function coin(x){ return '<g class="sp-coin"><circle cx="' + x + '" cy="75" r="14"/><circle class="sp-ring" cx="' + x + '" cy="75" r="8.5"/></g>'; }
// O index.html traz uma cópia deste desenho: tests/unit/splash.test.js confere se são iguais.
export var SPLASH_MARK = '<svg class="splash-logo" viewBox="0 0 160 160" aria-hidden="true" focusable="false">' + BALLOON + coin(44) + coin(80) + coin(116) + LEAF + '</svg>';

var reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
var shownAt = 0;   // 0 = desde que a página abriu (a tela do HTML)

export function splashHtml(msg){
  return '<div class="splash-in">' + SPLASH_MARK + '<div class="splash-brand">Grana <b>Leve</b></div>' +
    '<div class="splash-bar" aria-hidden="true"><i></i></div><p class="splash-msg" id="splashMsg">' + msg + '</p></div>';
}
function leave(el){
  if (!el || !el.isConnected) return;
  if (reduce){ el.remove(); return; }
  el.classList.add('is-leaving');
  setTimeout(function(){ el.remove(); }, 420);
}

// Mostra a tela de carregamento (de novo) com a mensagem. Versão curta (is-short): o balão já está lá, só a folha se desenha.
export function showSplash(msg){
  if (reduce) return;
  var el = document.getElementById('splash');
  if (!el){
    el = document.createElement('div'); el.id = 'splash'; el.className = 'splash is-short'; el.setAttribute('role', 'status');
    el.innerHTML = splashHtml(msg); document.body.appendChild(el);
  } else {
    el.classList.remove('is-leaving');
    var m = el.querySelector('.splash-msg'); if (m) m.textContent = msg;
  }
  shownAt = performance.now();
}
// Esconde depois de pelo menos minMs desde que apareceu (para a animação não piscar). Pode ser chamada de novo sem problema.
export function hideSplash(minMs){
  var el = document.getElementById('splash');
  if (!el) return;
  var wait = reduce ? 0 : Math.max(0, (minMs || 0) - (performance.now() - shownAt));
  clearTimeout(el._hideT);
  el._hideT = setTimeout(function(){ leave(el); }, wait);
}
// Primeira abertura da sessão: um pouquinho mais de tempo para a animação ser vista; nas seguintes, só o necessário.
export function firstLoadMin(){
  try { var first = !sessionStorage.getItem('gl_splash'); sessionStorage.setItem('gl_splash', '1'); return first ? 1900 : 250; } catch(e){ return 400; }
}
