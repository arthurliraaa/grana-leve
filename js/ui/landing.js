/*
 * Página inicial (antes de entrar): os blocos surgem ao rolar, as 48 pessoas da pesquisa acendem conforme
 * a resposta, a barra do topo fica sólida ao rolar e o celular mostra o app em uso (landing-phone.js).
 * Sem JavaScript ou para quem pede menos movimento, tudo já aparece pronto.
 */
import {initPhone} from './landing-phone.js';

var reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Pesquisa: 48 bonecos, um por resposta. Cada frase acende quantas pessoas responderam aquilo; passam sozinhas até alguém escolher uma.
var PEOPLE = 48, FACT_MS = 5000;
function initCrowd(){
  var box = document.getElementById('lpCrowd'), crowd = box && box.querySelector('.lp-people');
  if (!crowd) return;
  var facts = Array.prototype.slice.call(box.querySelectorAll('[data-fact]')), pct = box.querySelector('[data-crowd-pct]'), text = box.querySelector('[data-crowd-text]'), at = 0, raf = 0, timer = 0, chosen = false;
  crowd.innerHTML = Array.from({length: PEOPLE}, function(_, i){ return '<i style="--k:' + i + '"></i>'; }).join('');
  function show(i, animate){
    var label = facts[i].getAttribute('aria-label').match(/^(\d+)% (.*)$/), target = Number(label[1]), from = parseInt(pct.textContent, 10) || 0, start = null;
    at = i;
    facts.forEach(function(f, k){ f.setAttribute('aria-pressed', String(k === i)); });
    Array.prototype.forEach.call(crowd.children, function(p, k){ p.classList.toggle('on', k < Number(facts[i].getAttribute('data-fact'))); });
    text.textContent = label[2];
    cancelAnimationFrame(raf);
    if (!animate || reduce){ pct.textContent = target + '%'; return; }
    raf = requestAnimationFrame(function step(ts){
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / 800);
      pct.textContent = Math.round(from + (target - from) * (1 - Math.pow(1 - p, 3))) + '%';
      if (p < 1) raf = requestAnimationFrame(step);
    });
  }
  function auto(on){
    clearInterval(timer);
    box.classList.toggle('is-auto', on);
    if (on) timer = setInterval(function(){ if (!document.hidden) show((at + 1) % facts.length, true); }, FACT_MS);
  }
  facts.forEach(function(f, i){ f.addEventListener('click', function(){ chosen = true; auto(false); show(i, true); }); });
  if (reduce || typeof IntersectionObserver !== 'function'){ show(0); return; }
  pct.textContent = '0%';
  var seen = false;
  new IntersectionObserver(function(es){
    var on = es[es.length - 1].isIntersecting;
    if (on && !seen){ seen = true; show(0, true); }
    if (!chosen) auto(on);
  }, {threshold: .35}).observe(box);
}

// Na chamada final volta o celular do topo, já com o gasto anotado. É uma cópia: uma fonte só no HTML.
function copyPhone(){
  var from = document.querySelector('#lpStage .lp-phone'), to = document.getElementById('lpStageEnd');
  if (from && to) to.appendChild(from.cloneNode(true));
}

// A barra é transparente sobre o verde do topo e ganha fundo assim que a página rola.
function solidTopbar(root){
  var bar = document.querySelector('.topbar'), mark = document.createElement('div');
  if (!bar || typeof IntersectionObserver !== 'function'){ if (bar) bar.classList.add('is-solid'); return; }
  mark.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:16px;pointer-events:none';
  root.prepend(mark);
  new IntersectionObserver(function(es){ var e = es[es.length - 1]; bar.classList.toggle('is-solid', !e.isIntersecting && e.boundingClientRect.top < 0); }).observe(mark);
}

export function initLanding(){
  var root = document.getElementById('viewLanding');
  if (!root) return;
  solidTopbar(root);
  copyPhone();   // antes de initPhone, que volta a história para o começo
  initPhone();
  initCrowd();
  var items = Array.prototype.slice.call(root.querySelectorAll('[data-reveal]'));
  if (reduce || typeof IntersectionObserver !== 'function') return;   // aparece tudo, sem animar
  document.documentElement.classList.add('js-reveal');
  var io = new IntersectionObserver(function(entries){
    entries.forEach(function(e){
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    });
  }, {rootMargin: '0px 0px -8% 0px', threshold: 0.12});
  items.forEach(function(el){ io.observe(el); });
}
