/*
 * Escolha da categoria em um toque: as mais usadas viram botões com ícone e "Outras" abre a lista completa.
 * O <select> original continua sendo a fonte da verdade (valor, eventos, sugestão pela descrição): os botões leem e gravam nele.
 * Devolve {draw}: chame depois de trocar o valor do select por código, que não dispara evento.
 */
import {findById} from '../domain/util.js';
import {escapeHtml} from './dom.js';
import {categoryBadge, toneIcon} from './icons.js';
import {expenseCats, incomeCats} from './state.js';

var MAX = 7;   // com "Outras", duas linhas de quatro

export function catPicker(sel, typeOf){
  var box = document.createElement('div'), shown = [], type = '', open = false;
  var label = sel.labels && sel.labels[0];
  box.className = 'cat-pick'; box.setAttribute('role', 'group');
  box.setAttribute('aria-label', label ? label.textContent : 'Categoria');
  sel.insertAdjacentElement('beforebegin', box);
  sel.classList.add('cat-pick-list');

  function cats(){ return typeOf() === 'income' ? incomeCats() : expenseCats(); }
  // A ordem é a do select (mais usadas primeiro). Ela não muda enquanto a janela está aberta: só a última vaga troca,
  // para a categoria escolhida em "Outras" ou sugerida pela descrição também aparecer marcada.
  function pickShown(list){
    var ids = Array.from(sel.options).map(function(o){ return o.value; }).filter(function(id){ return findById(list, id); });
    if (type !== typeOf() || !shown.length || shown.some(function(id){ return ids.indexOf(id) < 0; })){ type = typeOf(); shown = ids.slice(0, MAX); }
    if (ids.indexOf(sel.value) >= 0 && shown.indexOf(sel.value) < 0) shown[shown.length - 1] = sel.value;
    return ids.length;
  }
  function draw(){
    var list = cats(), total = pickShown(list), isNew = sel.value === '__new', more = total > shown.length;
    sel.hidden = !(open || isNew);
    box.innerHTML = shown.map(function(id){
      var c = findById(list, id);
      return '<button type="button" data-cat-pick="' + escapeHtml(id) + '" aria-pressed="' + (sel.value === id) + '">' + categoryBadge(c) + '<span>' + escapeHtml(c.label) + '</span></button>';
    }).join('') + '<button type="button" data-cat-more aria-expanded="' + !sel.hidden + '">' + toneIcon(more ? 'grid' : 'plus', 'var(--text-secondary)') + '<span>' + (more ? 'Outras' : 'Nova') + '</span></button>';
  }
  function set(value){
    if (sel.value !== value) sel.value = value;
    sel.dispatchEvent(new Event('input', {bubbles: true}));
    sel.dispatchEvent(new Event('change', {bubbles: true}));
  }
  box.addEventListener('click', function(e){
    var b = e.target.closest('[data-cat-pick]');
    if (b){
      var id = b.getAttribute('data-cat-pick');
      open = false; set(id);
      var now = box.querySelector('[aria-pressed="true"]'); if (now) now.focus();
      return;
    }
    if (!e.target.closest('[data-cat-more]')) return;
    if (Array.from(sel.options).filter(function(o){ return o.value && o.value !== '__new'; }).length <= shown.length){ set('__new'); return; }
    open = sel.hidden; draw();
    if (!open) return;
    sel.focus();
    try { sel.showPicker(); } catch(ex){ /* navegador sem showPicker: a lista fica à vista para tocar */ }
  });
  sel.addEventListener('change', function(){ if (sel.value !== '__new') open = false; draw(); });
  draw();
  return {draw: draw};
}
