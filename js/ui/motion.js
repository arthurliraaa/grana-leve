/*
 * Movimento da interface feito por JavaScript (o resto é CSS, em css/frame.css): número que conta até o valor,
 * anel de progresso, “feito” no botão, linha recém-gravada em destaque e a festa da meta concluída.
 * Com “reduzir movimento” ligado no aparelho, tudo aparece pronto, sem animação.
 */
import {fmtMoney} from '../domain/money.js';
import {icon} from './dom.js';
import {valuesHidden} from './privacy.js';

export function calm(){ return typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches; }

// Valor em dinheiro que conta do anterior até o novo. key identifica o número entre um desenho e outro da tela
// (sem mudança de valor, não conta de novo). O texto final é sempre o do fmtMoney.
var last = {};
export function countMoney(el, key, value, format){
  if (!el) return;
  var show = format || fmtMoney, from = key in last ? last[key] : 0;
  last[key] = value;
  el.textContent = show(value);
  if (from === value || calm() || valuesHidden() || document.hidden || !el.offsetParent) return;
  var t0 = performance.now(), ms = 750, turn = (el._count = (el._count || 0) + 1);
  (function step(now){
    if (el._count !== turn || !el.isConnected) return;
    var p = Math.min(1, Math.max(0, (now - t0) / ms)), eased = 1 - Math.pow(1 - p, 3);
    el.textContent = show(p < 1 ? from + (value - from) * eased : value);
    if (p < 1) requestAnimationFrame(step);
  })(t0);
}
// Outra conta entrou no mesmo aparelho: os números voltam a contar do zero.
export function forgetCounts(){ last = {}; }

// Anel de progresso com algo no meio (ícone ou texto). pct de 0 a 100; opts: {size, stroke, color, label}.
export function ringHtml(pct, inner, opts){
  var o = opts || {}, size = o.size || 46, w = o.stroke || 4, r = (size - w) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, Number(pct) || 0));
  var circle = '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r.toFixed(2) + '" style="stroke-width:' + w + 'px';
  return '<span class="ring" style="width:' + size + 'px;height:' + size + 'px' + (o.color ? ';--ring:' + o.color : '') + '"' + (o.label ? ' role="img" aria-label="' + o.label + '"' : '') + '>' +
    '<svg viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true">' + circle + '" class="track"/>' +
    (p > 0 ? circle + ';--c:' + c.toFixed(1) + ';stroke-dasharray:' + (c * p / 100).toFixed(1) + ' ' + c.toFixed(1) + '" class="value"/>' : '') + '</svg>' + (inner || '') + '</span>';
}

// O botão vira um “feito” por um instante, antes de a janela fechar. Devolve uma promessa.
export function showDone(btn){
  if (!btn || calm()) return Promise.resolve();
  btn.style.minWidth = btn.offsetWidth + 'px';
  btn.classList.add('is-done');
  btn.innerHTML = icon('check') + '<span class="sr-only">Feito</span>';
  return new Promise(function(ok){ setTimeout(ok, 620); });
}

// Lançamento salvo: um cartão cobre a janela (ou o formulário), o ✓ se desenha e o valor aparece. Um toque adianta. Devolve uma promessa.
export function showSaved(host, type, amount){
  if (!host || calm()) return Promise.resolve();
  var el = document.createElement('div');
  el.className = 'saved-pop ' + (type === 'income' ? 'income' : 'expense'); el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<span class="saved-mark"><svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="43"/><path d="M29 50l13 13 26-29"/></svg></span>' +
    '<strong class="tabular">' + (type === 'income' ? '+ ' : '') + fmtMoney(amount) + '</strong><span>' + (type === 'income' ? 'Ganho registrado' : 'Gasto registrado') + '</span>';
  host.appendChild(el);
  return new Promise(function(ok){
    var t = setTimeout(end, 1250);
    function end(){ clearTimeout(t); el.classList.add('out'); setTimeout(function(){ el.remove(); }, 180); ok(); }
    el.addEventListener('click', end, {once: true});
  });
}

// Linha recém-gravada: fica marcada uma vez na próxima vez em que a lista for desenhada.
var fresh = {id: '', until: 0};
export function markFresh(id){ fresh = {id: String(id || ''), until: Date.now() + 2500}; }
export function isFresh(id){ return !!fresh.id && fresh.id === String(id) && Date.now() < fresh.until; }

// Meta concluída: papel picado saindo do elemento.
export function celebrate(el){
  if (calm() || !el || !el.animate) return;
  var r = el.getBoundingClientRect(), box = document.createElement('div'), colors = ['#0e6b5c', '#ef8354', '#8af0c5', '#eda100', '#4a3aa7'];
  box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;inset:0;z-index:120;pointer-events:none;overflow:hidden';
  document.body.appendChild(box);
  for (var i = 0; i < 46; i++){
    var bit = document.createElement('i'), x = r.left + r.width / 2, y = r.top + r.height / 2, far = 90 + Math.random() * 190, turn = Math.random() * Math.PI * 2;
    bit.style.cssText = 'position:absolute;left:' + x + 'px;top:' + y + 'px;width:' + (5 + Math.random() * 5) + 'px;height:' + (8 + Math.random() * 7) + 'px;border-radius:2px;background:' + colors[i % colors.length];
    box.appendChild(bit);
    bit.animate([{transform: 'none', opacity: 1}, {transform: 'translate(' + Math.cos(turn) * far + 'px,' + (Math.sin(turn) * far - 120) + 'px) rotate(' + (Math.random() * 500) + 'deg)', opacity: 1, offset: .45},
      {transform: 'translate(' + Math.cos(turn) * far * 1.25 + 'px,' + (Math.sin(turn) * far + 260) + 'px) rotate(' + (Math.random() * 900) + 'deg)', opacity: 0}],
      {duration: 1300 + Math.random() * 700, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards'});
  }
  setTimeout(function(){ box.remove(); }, 2100);
}
