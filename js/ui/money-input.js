/*
 * Campos de dinheiro (inputs com data-money), digitados como no app do banco: os números entram pelos centavos e o campo já
 * mostra o valor pronto ("1" -> "0,01", "1250" -> "12,50"). A conta está em typeMoney (js/domain/money.js).
 *
 * O resto do app continua usando Number(campo.value): a leitura devolve "1250.5", nunca "1.250,50". Ao gravar um número no
 * campo (editar um lançamento, por exemplo), ele aparece formatado. Valor colado vale pelo que está escrito: "1.500" é R$ 1.500,00.
 *
 * data-money="pct": o campo está em porcentagem (divisão em %, desconto em %). Aí a digitação é a comum, com vírgula.
 */
import {parseMoneyText, formatMoneyInput, typeMoney} from '../domain/money.js';

var native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
function isMoney(el){ return el.hasAttribute('data-money'); }
function isPct(el){ return el.getAttribute('data-money') === 'pct'; }
function moneyTarget(e){ var el = e.target; return el instanceof HTMLInputElement && isMoney(el) ? el : null; }
function toEnd(el){ var n = native.get.call(el).length; el.setSelectionRange(n, n); }

// Passa o campo de reais para porcentagem, e de volta, mantendo o número que já estava escrito.
export function setMoneyMode(el, pct){
  if (isMoney(el) && isPct(el) === pct) return;
  var v = el.value;
  el.setAttribute('data-money', pct ? 'pct' : '');
  el.inputMode = pct ? 'decimal' : 'numeric';
  el.value = v;
}

export function installMoneyInputs(){
  if (HTMLInputElement.prototype.__moneyInputs) return;
  Object.defineProperty(HTMLInputElement.prototype, '__moneyInputs', {value: true});
  Object.defineProperty(HTMLInputElement.prototype, 'value', {
    configurable: true, enumerable: native.enumerable,
    get: function(){
      var v = native.get.call(this);
      if (!isMoney(this)) return v;
      // Número sem zeros sobrando ("1500", "32.5"), como o campo de número devolvia. Texto que não é
      // valor conta como vazio (o formulário pede o valor).
      var n = isPct(this) ? v.replace(/[\s%]/g, '').replace(',', '.') : parseMoneyText(v);
      return n === '' || !isFinite(Number(n)) ? '' : String(Number(n));
    },
    set: function(v){ native.set.call(this, !isMoney(this) ? v : isPct(this) ? String(v == null ? '' : v).replace('.', ',') : formatMoneyInput(v)); }
  });

  // A tecla vale pelo fim do número, mesmo com o cursor no meio; com um trecho selecionado, ela troca o trecho.
  var before = null;
  document.addEventListener('beforeinput', function(e){
    var el = moneyTarget(e);
    before = null;
    if (!el) return;
    if (e.data && !/^[\d.,\s\-R$r]+$/.test(e.data)){ e.preventDefault(); return; }   // só números, vírgula, ponto, sinal de menos e "R$"
    if (!isPct(el) && el.selectionStart === el.selectionEnd) before = {el: el, text: native.get.call(el)};
  });
  // Na captura: quando as telas leem o campo, ele já está com o valor certo.
  document.addEventListener('input', function(e){
    var el = moneyTarget(e), was = before && before.el === el ? before.text : null, now;
    before = null;
    if (!el || isPct(el)) return;
    if (was !== null && e.inputType === 'insertText') now = typeMoney(was, e.data || '');
    else if (was !== null && e.inputType === 'deleteContentBackward') now = typeMoney(was, 'back');
    else {
      now = typeMoney('', native.get.call(el));
      if (/^delete/.test(e.inputType || '') && !Number(parseMoneyText(now))) now = '';   // apagou o trecho inteiro
    }
    if (now !== native.get.call(el)) native.set.call(el, now);
    if (document.activeElement === el) toEnd(el);
  }, true);
  document.addEventListener('paste', function(e){
    var el = moneyTarget(e), v = el && !isPct(el) && !el.readOnly && e.clipboardData ? parseMoneyText(e.clipboardData.getData('text')) : 'NaN';
    if (v === '' || v === 'NaN') return;
    e.preventDefault();
    native.set.call(el, formatMoneyInput(v));
    el.dispatchEvent(new Event('input', {bubbles: true}));
  });
  // O cursor fica no fim, onde os números entram. Trecho selecionado (Tab, toque duplo) fica como está.
  ['focusin', 'click'].forEach(function(type){
    document.addEventListener(type, function(e){
      var el = moneyTarget(e);
      if (el && !isPct(el)) setTimeout(function(){ if (document.activeElement === el && el.selectionStart === el.selectionEnd) toEnd(el); }, 0);
    });
  });
  // Ao sair do campo, avisa se sobrou algo que não é valor (só o sinal de menos, por exemplo).
  document.addEventListener('focusout', function(e){
    var el = moneyTarget(e);
    if (!el) return;
    var bad = native.get.call(el).trim() !== '' && el.value === '';
    el.classList.toggle('is-invalid', bad);
    el.setAttribute('aria-invalid', bad ? 'true' : 'false');
    el.title = bad ? 'Valor não reconhecido. Digite só os números: 1250 vira 12,50' : '';
  });

  // Campos criados com value="1500.5" (popups de edição) já aparecem como "1.500,50", com o teclado só de números e o 0,00 de guia.
  function tidy(root){
    var list = root.matches && root.matches('input[data-money]') ? [root] : root.querySelectorAll ? root.querySelectorAll('input[data-money]') : [];
    Array.prototype.forEach.call(list, function(el){
      if (isPct(el)) return;
      el.inputMode = 'numeric';
      if (!el.placeholder) el.placeholder = '0,00';
      var v = parseMoneyText(native.get.call(el));
      if (v !== '' && v !== 'NaN') native.set.call(el, formatMoneyInput(v));
    });
  }
  tidy(document);
  new MutationObserver(function(records){
    records.forEach(function(r){ Array.prototype.forEach.call(r.addedNodes, function(n){ if (n.nodeType === 1) tidy(n); }); });
  }).observe(document.body, {childList: true, subtree: true});
}
// Texto exatamente como aparece no campo (para mensagens e testes).
export function rawMoneyText(el){ return native.get.call(el); }
