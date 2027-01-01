/*
 * Esconder valores: troca “R$ 1.234,56” por “R$ ••••” só no texto da tela (os dados, os PDFs e o CSV não mudam).
 * Um observador cobre o que for desenhado depois, então nenhuma tela precisa saber disso.
 * Ficam à vista: janelas com campos para preencher ou conferir (nada é salvo sem a pessoa ver o valor) e os avisos rápidos.
 */
import {getPrefs, setPref} from '../data/session.js';
import {icon, qsa} from './dom.js';

var MONEY = /R\$\s?-?\d[\d.]*(?:,\d+)?(?:\s(?:mil|mi|bi)(?![a-zà-ú]))?/g, HIDDEN = 'R$ ••••';
var SKIP = '#toastWrap, #viewLanding, #viewAuth, option, script, style, textarea';
var originals = new WeakMap(), observer = null;

function skipped(el){
  if (!el || el.closest(SKIP)) return true;
  var win = el.closest('.modal');
  return !!win && !!win.querySelector('input, select, textarea');
}
function maskNode(n){
  var text = n.nodeValue;
  if (!text || text.indexOf('R$') < 0 || skipped(n.parentElement)) return;
  var masked = text.replace(MONEY, HIDDEN);
  if (masked === text) return;
  originals.set(n, {text: text, masked: masked});
  n.nodeValue = masked;
}
function textNodes(root, fn){
  if (root.nodeType === 3){ fn(root); return; }
  if (root.nodeType !== 1) return;
  var walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
  while (walk.nextNode()) list.push(walk.currentNode);
  list.forEach(fn);
}
function start(){
  if (observer) return;
  textNodes(document.body, maskNode);
  observer = new MutationObserver(function(changes){
    changes.forEach(function(c){
      if (c.type === 'characterData') maskNode(c.target);
      else c.addedNodes.forEach(function(n){ textNodes(n, maskNode); });
    });
  });
  observer.observe(document.body, {childList: true, subtree: true, characterData: true});
}
function stop(){
  if (!observer) return;
  observer.disconnect(); observer = null;
  // Só volta o que continua igual ao que foi escondido (a tela pode ter mudado o texto depois).
  textNodes(document.body, function(n){ var o = originals.get(n); if (o && n.nodeValue === o.masked) n.nodeValue = o.text; });
  originals = new WeakMap();
}

export function valuesHidden(){ return !!getPrefs().hideValues; }
// Aplica a escolha guardada (por conta, neste aparelho) e acerta os botões de olho.
export function syncPrivacy(){
  var on = valuesHidden();
  if (on) start(); else stop();
  document.documentElement.classList.toggle('values-off', on);   // a escala dos gráficos (sem “R$”) some pelo estilo (frame.css)
  qsa('[data-hide-values]').forEach(function(b){
    var label = on ? 'Mostrar valores' : 'Esconder valores';
    b.innerHTML = icon(on ? 'eye-off' : 'eye'); b.setAttribute('aria-label', label); b.title = label;
  });
}
export function toggleValues(){ setPref('hideValues', !valuesHidden()); syncPrivacy(); }
