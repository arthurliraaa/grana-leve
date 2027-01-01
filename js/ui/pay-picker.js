/*
 * Escolha da forma de pagamento em dois toques: primeiro o jeito (Pix ou débito, Crédito, Dinheiro, Vale), depois o banco.
 * Até 4 bancos viram etiquetas; com mais do que isso, uma lista curta só com os nomes (para não ocupar a tela).
 * O <select> original continua sendo a fonte da verdade (valor, eventos, preenchimento): aqui ele só fica fora da vista, e os
 * botões leem e gravam nele.
 */
import {findById} from '../domain/util.js';
import {lookOf} from '../domain/brands.js';
import {escapeHtml, icon, optionsHtml} from './dom.js';
import {State} from './state.js';

var MAX_CHIPS = 4;
var KINDS = [
  {id: 'acc', label: 'Pix/débito', full: 'Pix ou débito', list: 'accounts'},
  {id: 'card', label: 'Crédito', full: 'Cartão de crédito', list: 'cards'},
  {id: 'conta', label: 'Dinheiro', full: 'Dinheiro'},
  {id: 'vale', label: 'Vale', full: 'Vale-alimentação ou refeição', list: 'vouchers'},
  {id: 'goal', label: 'Meta', full: 'Dinheiro guardado em uma meta', list: 'goals'}   // só no Simular
];
function kindOf(value){ return value.split(':')[0]; }

export function payPicker(sel){
  if (!sel || sel._payPicker) return;
  sel._payPicker = true;
  var box = document.createElement('div'), last = {}, shown = null;
  box.className = 'pay-picker'; box.setAttribute('role', 'group');
  var label = sel.labels && sel.labels[0];
  box.setAttribute('aria-label', label ? label.textContent : 'Forma de pagamento');
  sel.classList.add('pay-native'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
  sel.parentElement.classList.add('pay-field');
  sel.insertAdjacentElement('afterend', box);

  function options(kind){ return Array.from(sel.options).filter(function(o){ return kindOf(o.value) === kind; }); }
  function itemOf(kind, o){ return kind.list && findById(State[kind.list], o.value.split(':')[1]); }
  function nameOf(kind, o){ if (kind.id === 'goal') return o.textContent.replace(/^Dinheiro da meta · /, ''); var item = itemOf(kind, o); return item ? item.name : o.textContent; }
  // A marca do banco (cor e sigla), a mesma do cartão dele em Contas e cartões.
  function mark(kind, o){
    var item = itemOf(kind, o), look = item ? lookOf(item) : null;
    return '<i class="pay-mark" aria-hidden="true"' + (look && look.color ? ' style="background:' + look.color + ';color:' + look.text + '"' : '') + '>' + (look ? escapeHtml(look.mark || '') : icon('target')) + '</i>';
  }
  function button(attr, on, html){
    return '<button type="button" ' + attr + ' aria-pressed="' + on + '"' + (sel.disabled ? ' disabled' : '') + '>' + html + '</button>';
  }
  function draw(){
    var value = sel.value, now = kindOf(value);
    last[now] = value;
    var kinds = KINDS.filter(function(k){ return options(k.id).length; }), kind = kinds.filter(function(k){ return k.id === now; })[0];
    // Sem conta cadastrada, "Dinheiro" vale também para Pix e débito.
    var noAcc = !options('acc').length;
    var banks = kind && kind.list ? options(now).filter(function(o){ return o.value.indexOf(':') > 0; }) : [];
    var isNew = shown !== null && shown !== now ? ' is-new' : '';
    box.innerHTML = '<div class="pay-kinds">' + kinds.map(function(k){
      var cash = k.id === 'conta' && noAcc;
      return button('data-pay-kind="' + k.id + '" title="' + (cash ? 'Dinheiro, Pix ou débito' : k.full) + '"', k.id === now, cash ? 'Dinheiro/Pix' : k.label);
    }).join('') + '</div>' + (!banks.length ? '' : banks.length > MAX_CHIPS ?
      '<select class="pay-more' + isNew + '" data-pay-list aria-label="Banco"' + (sel.disabled ? ' disabled' : '') + '>' + optionsHtml(banks.map(function(o){ return {id: o.value, label: nameOf(kind, o)}; }), value) + '</select>' :
      '<div class="pay-banks' + isNew + '">' + banks.map(function(o){
        return button('data-pay-value="' + escapeHtml(o.value) + '"', o.value === value, mark(kind, o) + '<span>' + escapeHtml(nameOf(kind, o)) + '</span>');
      }).join('') + '</div>');
    shown = now;
  }
  function choose(value, focusSel){
    if (sel.value !== value){
      sel.value = value;
      sel.dispatchEvent(new Event('input', {bubbles: true}));
      sel.dispatchEvent(new Event('change', {bubbles: true}));
    }
    var b = box.querySelector(focusSel); if (b) b.focus();
  }
  // Ao trocar o jeito de pagar: o último banco usado nele; senão, o mesmo banco que já estava escolhido; senão, o primeiro.
  function defaultFor(kindId){
    var opts = options(kindId), kind = KINDS.filter(function(k){ return k.id === kindId; })[0];
    if (last[kindId] && opts.some(function(o){ return o.value === last[kindId]; })) return last[kindId];
    var from = KINDS.filter(function(k){ return k.id === kindOf(sel.value); })[0];
    var cur = from && from.list && findById(State[from.list], sel.value.split(':')[1]);
    var same = cur && kind.list && opts.filter(function(o){
      var it = findById(State[kind.list], o.value.split(':')[1]);
      return it && it.name.trim().toLowerCase() === cur.name.trim().toLowerCase();
    })[0];
    return (same || opts[0]).value;
  }
  box.addEventListener('click', function(e){
    var k = e.target.closest('[data-pay-kind]'), v = e.target.closest('[data-pay-value]');
    if (k){ var id = k.getAttribute('data-pay-kind'); if (id !== kindOf(sel.value)) choose(defaultFor(id), '[data-pay-kind="' + id + '"]'); }
    else if (v) choose(v.getAttribute('data-pay-value'), '[data-pay-value][aria-pressed="true"]');
  });
  // A lista curta fica dentro do formulário, mas quem conta é o <select> original: os eventos dela param aqui.
  box.addEventListener('input', function(e){ if (e.target.matches('[data-pay-list]')) e.stopPropagation(); });
  box.addEventListener('change', function(e){
    if (!e.target.matches('[data-pay-list]')) return;
    e.stopPropagation(); choose(e.target.value, '[data-pay-list]');
  });
  sel.addEventListener('change', draw);
  sel.addEventListener('focus', function(){ var b = box.querySelector('[aria-pressed="true"]'); if (b) b.focus(); });   // toque no rótulo
  new MutationObserver(draw).observe(sel, {childList: true, attributes: true, attributeFilter: ['disabled']});
  draw();
}
