/*
 * O celular do topo da página inicial, contando em laço como se anota um gasto: o dedo toca no +, a folha sobe, o valor e
 * "mercado" são digitados, a categoria se acende, o gasto é salvo e os números da tela mudam junto com os balões em volta.
 *   - Tudo é uma função do tempo (draw(ms)): um relógio só, sem temporizador solto. Parar o relógio para a cena inteira.
 *   - O HTML (index.html, #lpStage) já traz o fim da história. Quem pede menos movimento fica com ele, parado.
 *   - O relógio só anda com o celular à vista: fora da tela, com a aba escondida ou dentro do app, nada roda.
 * O estilo está em css/landing.css (.lp-*).
 */
import {fmtMoney} from '../domain/money.js';

// Números da demonstração, antes e depois do gasto. tests/unit/landing-phone.test.js confere as contas e o HTML.
export var SPEND = 30, BILLS = 340, DAYS = 15, LIMIT = 600;
export var BEFORE = {balance: 2440, spent: 1480, free: 2100, food: 356};
export var AFTER = {balance: 2410, spent: 1510, free: 2070, food: 386};
export function perDay(free){ return 'R$\u00a0' + Math.round(free / DAYS) + ' por dia'; }

// Roteiro, em ms.
var T = {finger1: 700, tapPlus: 1620, sheetUp: 1860, values: [2560, 2800, 3080], word: 3420, cat: 4330, finger2: 4480, tapSave: 5480, done: 5640,
  sheetDown: 6340, count: 6640, row: 6620, note: 6900, fadeOut: 10900, fadeIn: 11280, end: 11700};
var VALUES = ['R$\u00a00,00', 'R$\u00a03', 'R$\u00a030', 'R$\u00a030,00'], WORD = 'mercado', KEYS = [0, 120, 215, 345, 430, 545, 650];
export var TOTAL = T.end;
export var FINAL = T.fadeOut - 1;   // o instante parado de quem pede menos movimento

/* ---------- contas do movimento ---------- */
function part(t, from, ms){ return Math.max(0, Math.min(1, (t - from) / ms)); }
function soft(p){ return 1 - Math.pow(1 - p, 4); }                          // sai rápido e pousa devagar
function hand(p){ return p * p * p * (10 + p * (6 * p - 15)); }             // mão de gente: acelera e freia sem tranco
function spring(p){ return p >= 1 ? 1 : 1 - Math.exp(-6 * p) * Math.cos(7.5 * p); }
function bump(t, at, down, up){ var d = part(t, at, down), u = part(t, at + down, up); return d < 1 ? hand(d) : 1 - soft(u); }   // aperta e solta
function curve(a, b, p, bend){   // caminho levemente arqueado entre dois pontos
  var mx = (a.x + b.x) / 2 + (b.y - a.y) * bend, my = (a.y + b.y) / 2 - (b.x - a.x) * bend, q = 1 - p;
  return {x: q * q * a.x + 2 * q * p * mx + p * p * b.x, y: q * q * a.y + 2 * q * p * my + p * p * b.y};
}

/* ---------- desenho ---------- */
var stage = null, screen = null, el = {}, spots = null, seen = new Map();
// Só escreve no elemento quando o valor muda: nos trechos parados o quadro não custa nada.
function put(name, prop, value){
  var key = name + '.' + prop;
  if (!el[name] || seen.get(key) === value) return;
  seen.set(key, value);
  if (prop === 'text') el[name].textContent = value; else el[name].style[prop] = value;
}
function num(n){ return Math.round(n * 1000) / 1000; }

// Centro de um elemento dentro da tela do celular, sem contar transform (a folha é medida já no lugar).
function center(node){
  var x = node.offsetWidth / 2, y = node.offsetHeight / 2;
  for (var n = node; n && n !== screen; n = n.offsetParent){ x += n.offsetLeft; y += n.offsetTop; }
  return {x: x, y: y};
}
function measure(){
  var w = screen.offsetWidth, h = screen.offsetHeight, save = center(el.save);
  if (!w) return false;
  spots = {start: {x: w * .84, y: h * .64}, plus: center(el.plus), from: {x: w * .8, y: h * .6}, save: {x: save.x + w * .1, y: save.y}};
  return true;
}

function draw(t){
  if (!spots && !measure()) return;
  // dedo: vai ao +, toca e sai; volta para o Salvar, toca e sai
  var second = t >= T.finger2, p = second ? part(t, T.finger2 + 120, 800) : part(t, T.finger1 + 120, 700);
  var at = second ? curve(spots.from, spots.save, hand(p), -.16) : curve(spots.start, spots.plus, hand(p), .18);
  var tap = second ? T.tapSave : T.tapPlus, gone = part(t, tap + 200, 240);
  put('finger', 'transform', 'translate(' + num(at.x) + 'px,' + num(at.y + gone * 10) + 'px)');
  put('finger', 'opacity', num(part(t, second ? T.finger2 : T.finger1, 260) * (1 - gone)));
  put('press', 'transform', 'scale(' + num(1 - .26 * bump(t, tap - 90, 110, 260)) + ')');

  // o + afunda e solta uma onda
  put('plus', 'transform', 'scale(' + num(1 - .14 * bump(t, T.tapPlus - 40, 100, 320)) + ')');
  var wave = part(t, T.tapPlus + 40, 560);
  put('ripple', 'transform', 'scale(' + num(1 + soft(wave) * .95) + ')');
  put('ripple', 'opacity', num(wave > 0 && wave < 1 ? .42 * (1 - wave) : 0));

  // folha
  var up = soft(part(t, T.sheetUp, 480)), down = hand(part(t, T.sheetDown, 400)), open = up * (1 - down);
  put('sheet', 'transform', 'translateY(' + num((1 - open) * 101) + '%)');
  put('shade', 'opacity', num(open * .62));
  var v = 0; T.values.forEach(function(ms){ if (t >= ms) v++; });
  put('value', 'text', VALUES[v]);
  put('value', 'opacity', v ? 1 : .35);
  var letters = 0; KEYS.forEach(function(ms){ if (t >= T.word + ms) letters++; });
  put('desc', 'text', WORD.slice(0, letters));
  var lastKey = t < T.word - 120 ? Math.max(T.sheetUp, v ? T.values[v - 1] : 0) : T.word + (letters ? KEYS[letters - 1] : -120);
  var lit = Math.floor((t - lastKey) / 480) % 2 === 0 ? 1 : 0;   // o cursor fica aceso enquanto se digita e pisca na espera
  put('caret1', 'opacity', t < T.word - 120 ? lit : 0);
  put('caret2', 'opacity', t >= T.word - 120 && t < T.tapSave ? lit : 0);
  var cat = part(t, T.cat, 260);
  put('cat', 'opacity', num(cat));
  put('cat', 'transform', 'scale(' + num(.9 + .1 * spring(cat)) + ')');

  // Salvar gasto vira feito
  var ok = part(t, T.done, 200);
  put('save', 'transform', 'scale(' + num(1 - .045 * bump(t, T.tapSave - 40, 100, 320)) + ')');
  put('saveText', 'opacity', num(1 - part(t, T.done, 120)));
  put('saved', 'opacity', num(ok));
  put('tick', 'opacity', ok > 0 ? 1 : 0);
  put('tick', 'strokeDashoffset', num(1 - hand(part(t, T.done + 80, 360))));

  // números: do valor de antes ao de depois. No fim a tela apaga, volta ao começo e acende de novo.
  var back = t >= T.fadeIn, c = back ? 0 : soft(part(t, T.count, 900));
  function mix(k){ return c >= 1 ? AFTER[k] : BEFORE[k] + (AFTER[k] - BEFORE[k]) * c; }
  var free = mix('free'), day = perDay(free);
  put('balance', 'text', fmtMoney(mix('balance'))); put('spent', 'text', fmtMoney(mix('spent'))); put('free', 'text', fmtMoney(free));
  put('day', 'text', day); put('day2', 'text', day);
  put('left', 'text', 'Sobram ' + fmtMoney(LIMIT - mix('food')));
  put('bar', 'transform', 'scaleX(' + num(mix('food') / LIMIT) + ')');
  var dim = num(back ? hand(part(t, T.fadeIn, T.end - T.fadeIn)) : 1 - hand(part(t, T.fadeOut, T.fadeIn - T.fadeOut)));
  ['balance', 'spent', 'free', 'day', 'day2', 'left', 'rows'].forEach(function(k){ put(k, 'opacity', dim); });

  // a linha nova abre espaço no topo da lista e acende
  var row = back ? 0 : soft(part(t, T.row, 520));
  put('rows', 'transform', 'translateY(' + num((row - 1) * 100 / 3) + '%)');
  put('newrow', 'opacity', num(back ? 0 : part(t, T.row + 120, 300)));
  put('glow', 'opacity', num(back ? 0 : .2 * part(t, T.row + 200, 260) * (1 - hand(part(t, T.row + 1100, 1100)))));

  // balão "Anotado em Alimentação"
  var note = back ? 0 : part(t, T.note, 560);
  put('note', 'opacity', num(back ? 0 : Math.min(part(t, T.note, 180), dim)));
  put('note', 'transform', 'translateY(' + num((1 - spring(note)) * 14) + 'px) scale(' + num(.92 + .08 * spring(note)) + ')');
}

/* ---------- relógio ---------- */
var now = 0, last = 0, raf = 0, inView = false, calm = null, held = false;
function covered(){ var b = document.body.classList; return b.contains('auth-open') || b.contains('modal-open') || !!document.getElementById('splash'); }
function tick(ms){
  raf = requestAnimationFrame(tick);
  var step = last ? Math.min(50, ms - last) : 0;   // voltou de uma pausa: continua de onde parou, sem pulo
  last = ms;
  if (covered()) return;
  now = (now + step) % TOTAL;
  draw(now);
}
function sync(){
  var go = inView && !document.hidden && !held && !calm.matches;
  stage.classList.toggle('is-live', go);
  if (go && !raf){ last = 0; raf = requestAnimationFrame(tick); }
  if (!go && raf){ cancelAnimationFrame(raf); raf = 0; }
}
// Para no instante pedido (fotos e testes).
export function holdAt(ms){ held = true; sync(); spots = null; draw(ms); }

export function initPhone(){
  stage = document.getElementById('lpStage');
  if (!stage || typeof IntersectionObserver !== 'function' || typeof matchMedia !== 'function') return;   // fica o desenho parado do HTML
  screen = stage.querySelector('.lp-screen');
  Array.prototype.forEach.call(stage.querySelectorAll('[data-lp]'), function(n){ el[n.getAttribute('data-lp')] = n; });
  calm = matchMedia('(prefers-reduced-motion: reduce)');
  if (!calm.matches) draw(0);
  calm.addEventListener('change', function(){ if (calm.matches) draw(FINAL); sync(); });
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(function(es){ inView = es[es.length - 1].isIntersecting; sync(); }, {threshold: 0.2}).observe(screen);
  if (typeof ResizeObserver === 'function') new ResizeObserver(function(){ spots = null; }).observe(screen);   // mudou de tamanho: mede de novo
}
