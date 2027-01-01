/*
 * Gráfico de linha pequeno (o do Início): uma ou duas linhas, com a dica que acompanha o dedo, o mouse ou as setas do teclado.
 * Os valores chegam prontos; aqui só o desenho. A lista de valores em texto (para leitor de tela) é de quem chama.
 */
import {escapeHtml} from './dom.js';
import {calm} from './motion.js';

// Marcas “redondas” do eixo: 3 a 4 espaços entre o menor e o maior valor.
function ticksFor(min, max){
  var span = (max - min) || 1, step = Math.pow(10, Math.floor(Math.log10(span / 3)));
  [1, 2, 2.5, 5, 10].some(function(m){ if (span / (step * m) <= 4){ step *= m; return true; } return false; });
  var lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, out = [];
  for (var v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

// el: onde desenhar. o: {label (descrição), count (pontos no eixo), ticks: [{i, text}], axis(v) -> texto do eixo,
//   series: [{color, values: [número|null], area, dashFrom (índice em que a linha vira tracejada), dot (índice do ponto em destaque)}],
//   tip(i) -> [linhas de texto] ou null}
export function lineChart(el, o){
  el._chart = o;
  draw(el, !calm());
  if (!el._watch && typeof ResizeObserver === 'function'){
    el._watch = new ResizeObserver(function(){ if (el._chart && el.clientWidth && Math.abs(el.clientWidth - el._w) > 2) draw(el, false); });
    el._watch.observe(el);
  }
}
function draw(el, animate){
  var o = el._chart, w = el.clientWidth || 560, h = w < 420 ? 190 : 220;
  el._w = w;
  var all = [0]; o.series.forEach(function(s){ s.values.forEach(function(v){ if (v !== null && v !== undefined) all.push(v); }); });
  var ticks = ticksFor(Math.min.apply(null, all), Math.max.apply(null, all)), lo = ticks[0], hi = ticks[ticks.length - 1];
  var left = Math.max.apply(null, ticks.map(function(t){ return o.axis(t).length; })) * 6.6 + 12, right = 10, top = 10, bottom = 26;
  function x(i){ return left + (w - left - right) * (o.count > 1 ? i / (o.count - 1) : 0); }
  function y(v){ return top + (h - top - bottom) * (1 - (v - lo) / ((hi - lo) || 1)); }
  function path(s, a, b){ var d = ''; for (var i = a; i <= b; i++) if (s.values[i] !== null && s.values[i] !== undefined) d += (d ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(s.values[i]).toFixed(1); return d; }
  function last(s){ for (var i = s.values.length - 1; i >= 0; i--) if (s.values[i] !== null && s.values[i] !== undefined) return i; return 0; }
  function first(s){ for (var i = 0; i < s.values.length; i++) if (s.values[i] !== null && s.values[i] !== undefined) return i; return 0; }
  var html = '<svg class="line-svg' + (animate ? ' is-new' : '') + '" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" role="img" tabindex="0" aria-label="' + escapeHtml(o.label) + '">' +
    ticks.map(function(t){ return '<line class="grid' + (t === 0 ? ' zero' : '') + '" x1="' + left + '" x2="' + (w - right) + '" y1="' + y(t).toFixed(1) + '" y2="' + y(t).toFixed(1) + '"/><text class="tick money-tick" x="' + (left - 10) + '" y="' + (y(t) + 4).toFixed(1) + '" text-anchor="end">' + escapeHtml(o.axis(t)) + '</text>'; }).join('') +
    o.ticks.map(function(t, n){ return '<text class="tick" x="' + x(t.i).toFixed(1) + '" y="' + (h - 6) + '" text-anchor="' + (n === 0 ? 'start' : n === o.ticks.length - 1 ? 'end' : 'middle') + '">' + escapeHtml(t.text) + '</text>'; }).join('');
  o.series.forEach(function(s){
    var a = first(s), b = last(s), cut = s.dashFrom === undefined ? b : Math.min(b, s.dashFrom);
    if (s.area) html += '<path class="area" d="' + path(s, a, cut) + 'L' + x(cut).toFixed(1) + ' ' + y(Math.max(lo, 0)).toFixed(1) + 'L' + x(a).toFixed(1) + ' ' + y(Math.max(lo, 0)).toFixed(1) + 'Z" style="fill:' + s.color + '"/>';
    html += '<path class="line" pathLength="1" d="' + path(s, a, cut) + '" style="stroke:' + s.color + '"/>';
    if (b > cut) html += '<path class="line soft" d="' + path(s, cut, b) + '" style="stroke:' + s.color + '"/>';
    if (s.dot !== undefined) html += '<circle class="dot" cx="' + x(s.dot).toFixed(1) + '" cy="' + y(s.values[s.dot]).toFixed(1) + '" r="5" style="fill:' + s.color + '"/>';
  });
  html += '<g class="cross" visibility="hidden"><line y1="' + top + '" y2="' + (h - bottom) + '"/>' + o.series.map(function(s){ return '<circle r="5" style="fill:' + s.color + '"/>'; }).join('') + '</g></svg><div class="chart-tooltip" role="status" hidden></div>';
  el.innerHTML = html;

  var svg = el.firstChild, tip = el.lastChild, cross = svg.querySelector('.cross'), at = -1;
  function hide(){ at = -1; tip.hidden = true; cross.setAttribute('visibility', 'hidden'); }
  function show(i){
    i = Math.max(0, Math.min(o.count - 1, i));
    var lines = o.tip(i);
    if (!lines){ hide(); return; }
    at = i; cross.setAttribute('visibility', 'visible');
    cross.firstChild.setAttribute('x1', x(i)); cross.firstChild.setAttribute('x2', x(i));
    o.series.forEach(function(s, n){ var c = cross.childNodes[n + 1], v = s.values[i], on = v !== null && v !== undefined; c.setAttribute('visibility', on ? 'inherit' : 'hidden'); if (on){ c.setAttribute('cx', x(i)); c.setAttribute('cy', y(v)); } });
    tip.innerHTML = lines.map(function(l, n){ return n ? '<span>' + escapeHtml(l) + '</span>' : '<strong>' + escapeHtml(l) + '</strong>'; }).join('');
    tip.hidden = false;
    var tw = tip.offsetWidth, px = x(i) + 14; if (px + tw > w) px = x(i) - tw - 14;
    tip.style.left = Math.max(0, px) + 'px'; tip.style.top = '6px';
  }
  function fromPointer(e){ var r = svg.getBoundingClientRect(); show(Math.round(((e.clientX - r.left) * w / r.width - left) / (w - left - right) * (o.count - 1))); }
  svg.addEventListener('pointermove', fromPointer); svg.addEventListener('pointerdown', fromPointer);
  svg.addEventListener('pointerleave', hide); svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', function(e){
    var step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    show(at < 0 ? last(o.series[0]) : at + step);
  });
}
