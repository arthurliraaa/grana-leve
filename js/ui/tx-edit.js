/*
 * Lançamento: popup do botão +, edição, estorno, compra parcelada inteira e adiantamento de parcelas.
 * Parte da interface separada do app.js (veja o comentário no topo do app.js).
 */
import {purchaseDateOf} from '../domain/transactions.js';
import {todayKey, toDateKey, parseDate, formatDateBr, formatDateFull, validDateStr, monthBounds, shiftMonthKey, addMonthsIso} from '../domain/dates.js';
import {money, sumMoney, fmtMoney, formatMoneyInput, splitAmount} from '../domain/money.js';
import {frequentEntries} from '../domain/habits.js';
import {findById} from '../domain/util.js';
import * as Cats from '../domain/categories.js';
import {CUSTOM_COLORS} from '../domain/categories.js';
import * as Tx from '../domain/transactions.js';
import {clampInstall, isPersonal, reversalsOf, reversalPlan} from '../domain/transactions.js';
import * as Cards from '../domain/cards.js';
import {invoiceKeyFor, invoiceLabel} from '../domain/cards.js';
import {Store} from '../data/store.js';
import {budgetAlerts, alertPercent} from '../domain/budgets.js';
import {getPrefs, setPref} from '../data/session.js';

import {qs, qsa, escapeHtml, optionsHtml, icon, resolveVar, toast, toastAction, autoFocus} from './dom.js';
import {openModal} from './modal.js';
import {openQuickEntry} from './chat.js';
import {paymentLabel} from './home-tab.js';
import {renderAll, showTab, withPart} from './shell.js';
import {State, accountName, budgetLimit, catBadge, catLabel, catOptions, categoryNameProblem, categorySelectHtml, wireCategorySuggestion, expandInstallments, expenseCategoryTotals, expenseCats, incomeCats, installmentGroups, invoiceStatus, k, sortTransactions} from './state.js';
import {accountSelectHtml, addCategory, applyPayment, attachOthers, cardIdOf, fillSplitPair, splitHint, installExtrasHtml, installStepperHtml, installSummary, othersToast, paymentOptions, paymentValue, populateCategorySelect, readInstallExtras} from './tx-list.js';
import {payPicker} from './pay-picker.js';
import {catPicker} from './cat-picker.js';
import {categoryIcon} from './icons.js';
import {markFresh, showDone, showSaved} from './motion.js';
import {othersHtml, readOthers, wireOthers} from './tx-others.js';

/* ---------- Popup de lançamento (botão + e edição) ---------- */
export function txModalBody(t, isEdit){
  var inst = isEdit && t.installment;
  var type = t.type || 'expense';
  function typeBtn(id, label){ return '<button type="button" data-type="' + id + '"' + (type === id ? ' class="active"' : '') + (inst ? ' disabled' : '') + '>' + label + '</button>'; }
  var today = todayKey(), date = t.date || today;
  function dayBtn(iso, label){ return '<button type="button" class="chip" data-m-day="' + iso + '" aria-pressed="' + (date === iso) + '">' + label + '</button>'; }
  return (t.saved ? savedStripHtml(t.saved) : '') + '<div class="lq-top"><div class="type-toggle" id="mType" role="group" aria-label="Tipo de lançamento">' + typeBtn('expense', 'Gasto') + typeBtn('income', 'Ganho') + '</div>' +
      (isEdit ? '' : '<button type="button" class="btn btn-ghost lq-write" data-m-chat title="Escreva do seu jeito, como “gastei 30 no mercado”">' + icon('chat') + 'Escrever</button>') + '</div>' +
    (isEdit || t.amount || t.description ? '' : againHtml()) +
    '<div class="field lq-value"><label for="mAmount">' + (inst ? 'Valor da parcela' : 'Valor') + '</label><span class="money-input"><span>R$</span><input id="mAmount" name="amount" type="text" data-money autocomplete="off" inputmode="numeric" placeholder="0,00" value="' + (t.amount || '') + '"></span>' +
      (isEdit ? '' : '<button type="button" class="linklike sal-link" id="mSalaryLink" data-m-salary hidden>É salário? Calcular o líquido</button>') + '</div>' +
    '<div class="field"><label for="mDesc">O que foi? <span class="opt">(opcional)</span></label><input id="mDesc" name="desc" type="text" maxlength="80" placeholder="Ex: mercado da semana" autocomplete="off" enterkeyhint="done" value="' + escapeHtml(inst ? t.installment.baseDescription : (t.description || '')) + '"></div>' +
    '<div class="field"><label for="mCategory">Categoria</label><select id="mCategory" name="category"></select><span class="field-hint" id="mCatHint" aria-live="polite" hidden></span></div>' +
    '<div class="field" id="mNewCatField" hidden><label for="mNewCat">Nome da nova categoria</label><input id="mNewCat" name="newCat" type="text" maxlength="30" placeholder="Ex: Pets, Academia"></div>' +
    '<div class="field" id="mPayField"><label for="mPay">Como pagou</label><select id="mPay" name="pay"' + (inst ? ' disabled' : '') + '></select></div>' +
    accountSelectHtml('mAcc', 'acc', 'Entrou em', isEdit ? (t.type === 'income' ? t.accountId : undefined) : t.acc) +
    (isEdit ? '' : '<div class="field lq-install" id="mInstallField" hidden><label for="mInstall">Parcelas</label>' + installStepperHtml('mInstall', 'install') + '<span class="field-hint tabular" id="mInstallHint">À vista</span>' + installExtrasHtml('mIx') + '</div>') +
    '<div class="field"><label for="mDate">Quando</label><div class="lq-days">' + (inst ? '' : dayBtn(today, 'Hoje') + dayBtn(dayBefore(today), 'Ontem')) +
      '<input id="mDate" name="date" type="date" min="1900-01-01" max="3000-12-31" value="' + escapeHtml(date) + '"' + (inst ? ' disabled' : '') + '></div></div>' +
    // O que quase ninguém usa em todo lançamento fica junto, recolhido.
    (isEdit ? '' : '<details class="more-options" id="mMore"><summary><span>Mais opções</span><span class="opt">dividir, pagar por alguém</span></summary>') +
    (isEdit ? '' : '<details class="more-options" id="mPay2Box"><summary><span>Pagar com mais de uma forma</span><span class="opt">ex.: dois cartões</span></summary>' +
      '<div class="field"><label for="mAmount1">Quanto vai na primeira forma</label><span class="money-input"><span>R$</span><input id="mAmount1" name="amount1" type="text" data-money autocomplete="off" inputmode="numeric"></span></div>' +
      '<div class="field"><label for="mPay2">Segunda forma de pagamento</label><select id="mPay2" name="pay2"></select></div>' +
      '<div class="field"><label for="mAmount2">Quanto vai na segunda forma</label><span class="money-input"><span>R$</span><input id="mAmount2" name="amount2" type="text" data-money autocomplete="off" inputmode="numeric"></span><span class="field-hint tabular" id="mPay2Hint">Informe quanto vai em uma das formas: a outra recebe o que sobrar do total.</span></div>' +
      '<div class="field" id="mInstall2Field" hidden><label for="mInstall2">Parcelas na segunda</label>' + installStepperHtml('mInstall2', 'install2') + '</div></details>' + othersHtml() + '</details>') +
    (inst ? '<p class="field-hint">Parcela ' + t.installment.n + ' de ' + t.installment.total + '. Categoria e descrição mudam em todas as parcelas; o valor muda só nesta (ex.: juros). Para mudar o total, o número de parcelas, o cartão ou a data, ou para dividir os valores igualmente de novo, edite a compra inteira.</p>' : '') +
    (inst || (isEdit && t.type === 'expense' && !t.writeOff) ? '<div class="lq-tools">' +
      (inst ? '<button type="button" class="btn btn-ghost btn-sm" data-m-group>' + icon('edit') + 'Editar a compra inteira</button>' : '') +
      (isEdit && t.type === 'expense' && !t.writeOff ? '<button type="button" class="btn btn-ghost btn-sm" data-m-reversal>' + icon('undo') + 'Registrar estorno</button>' : '') + '</div>' : '');
}
// Gastos que a pessoa costuma repetir: um toque preenche tudo e ela só confere e salva.
function againHtml(){
  var list = frequentEntries(State.transactions, todayKey());
  if (!list.length) return '';
  return '<div class="lq-again" id="mAgain" role="group" aria-label="Repetir um gasto de sempre"><span class="opt">Repetir</span>' + list.map(function(x){
    return '<button type="button" class="chip" data-m-again="' + escapeHtml(x.last.id) + '"><span>' + escapeHtml(x.description || catLabel(x.category, 'expense')) + '</span> <span class="tabular">' + fmtMoney(x.amount) + '</span></button>';
  }).join('') + '</div>';
}
function dayBefore(iso){ var d = parseDate(iso); d.setDate(d.getDate() - 1); return toDateKey(d); }

// O que acabou de ser salvo, no alto da janela que continua aberta. O texto entra depois (role=status é lido quando muda).
function savedStripHtml(s){
  return '<div class="lq-saved">' + icon('check') + '<span role="status" id="mSaved"></span>' +
    (s.list ? '<button type="button" class="linklike" data-m-undo>Desfazer</button>' : '') + '</div>';
}
// Lançamento novo: depois de salvar, a janela volta limpa para o próximo (mesmo tipo, data e forma de pagamento) até a pessoa fechar.
// t.once: salva um só e fecha (ex.: o que faltava na conferência da fatura).
export async function openTxModal(t){
  var r = await txModal(t);
  while (r && r.again) r = await txModal(r.again);
  return r;
}
async function txModal(t){
  var isEdit = !!(t && t.id);
  t = t || {type: 'expense'};
  var inst = isEdit && t.installment;
  var mType = t.type || 'expense';
  return openModal({
    steady: !!t.saved, cancelLabel: t.saved ? 'Concluir' : undefined,
    title: isEdit ? 'Editar lançamento' : 'Novo lançamento', cls: 'modal-entry',
    body: txModalBody(t, isEdit),
    submitLabel: isEdit ? 'Salvar alterações' : 'Salvar gasto',
    onOpen: function(modal, close){
      var catSel = qs('#mCategory', modal), paySel = qs('#mPay', modal), instSel = qs('#mInstall', modal);
      var cats = null, dateEl = qs('#mDate', modal), saveBtn = qs('.modal-actions [type=submit]', modal);
      function syncNewCat(){ qs('#mNewCatField', modal).hidden = catSel.value !== '__new'; if (cats) cats.draw(); }
      // O botão diz o que vai ser salvo ("Salvar gasto de R$ 30,00"): dá para conferir sem subir a tela.
      function syncSave(){
        if (isEdit || saveBtn.classList.contains('is-done')) return;
        var v = money(qs('#mAmount', modal).value);
        saveBtn.textContent = 'Salvar ' + (mType === 'income' ? 'ganho' : 'gasto') + (v > 0 ? ' de ' + fmtMoney(v) : '');
      }
      function syncDay(){ qsa('[data-m-day]', modal).forEach(function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-m-day') === dateEl.value)); }); }
      function fillCats(selected){
        catSel.innerHTML = categorySelectHtml(mType, selected, true);
        syncNewCat();
      }
      // Lançamento novo: a categoria acompanha a descrição até a pessoa escolher outra.
      var resetSuggestion = isEdit ? null : wireCategorySuggestion(qs('#mDesc', modal), catSel, qs('#mCatHint', modal), function(){ return mType; });
      if (!isEdit) qs('#mDesc', modal).addEventListener('input', syncNewCat);   // a sugestão troca o valor sem avisar: os botões acompanham
      function fillInstall(){
        if (instSel) qs('#mInstallHint', modal).textContent = installSummary(modal, 'mIx', clampInstall(instSel.value), money(qs('#mAmount', modal).value),
          qs('#mDate', modal).value, cardIdOf(paySel.value));
      }
      // Pagou por alguém / dividir (só em lançamento novo): precisa do total e das parcelas já vencidas para o resumo.
      var others = isEdit ? null : wireOthers(modal, {
        isExpense: function(){ return mType === 'expense'; },
        info: function(){
          var onCard = mType === 'expense' && !!cardIdOf(paySel.value), n = onCard ? clampInstall(instSel.value) : 1;
          var ex = readInstallExtras(modal, 'mIx', n, qs('#mDate', modal).value, cardIdOf(paySel.value));
          return {n: n, start: ex.start, total: Tx.purchaseTotal(money(qs('#mAmount', modal).value), n, ex.per)};
        }
      });
      // Segunda forma de pagamento (lançamento novo): parcelas só se for cartão; o texto mostra como o total se divide.
      var pay2Box = qs('#mPay2Box', modal), pay2Sel = qs('#mPay2', modal);
      function syncPay2(){
        if (!pay2Sel) return;
        qs('#mInstall2Field', modal).hidden = !(pay2Sel.value.indexOf('card:') === 0 && pay2Sel.value !== 'card:none');
        qs('#mPay2Hint', modal).textContent = splitHint(money(qs('#mAmount', modal).value), money(qs('#mAmount1', modal).value), money(qs('#mAmount2', modal).value));
      }
      function sync(){
        var isExp = mType === 'expense';
        syncSave();
        if (others) others.sync();
        if (qs('#mAgain', modal)) qs('#mAgain', modal).hidden = !isExp;
        if (qs('#mSalaryLink', modal)) qs('#mSalaryLink', modal).hidden = isExp;   // ganho: calcular o líquido do salário (como no formulário da aba)
        qs('#mPayField', modal).hidden = !isExp;
        if (pay2Box) pay2Box.hidden = !isExp;
        if (qs('#mMore', modal)) qs('#mMore', modal).hidden = !isExp;
        syncPay2();
        if (qs('#mAccField', modal)) qs('#mAccField', modal).hidden = isExp;
        if (!instSel) return;
        var onCard = isExp && paySel.value.indexOf('card:') === 0 && paySel.value !== 'card:none';
        qs('#mInstallField', modal).hidden = !onCard;
        if (!onCard){ instSel.value = '1'; fillInstall(); }
      }
      var payOpts = paymentOptions();
      paySel.innerHTML = optionsHtml(payOpts, isEdit ? paymentValue(t) : t.pay && findById(payOpts, t.pay) ? t.pay : payOpts[0].id);
      if (pay2Sel){
        var second = payOpts.filter(function(o){ return o.id.indexOf('card:') === 0 && o.id !== paySel.value; })[0] || payOpts.filter(function(o){ return o.id !== paySel.value; })[0] || payOpts[0];
        pay2Sel.innerHTML = optionsHtml(payOpts, second.id);
        modal.addEventListener('input', function(e){
          if (e.target.id !== 'mAmount' && e.target.id !== 'mAmount1' && e.target.id !== 'mAmount2') return;
          fillSplitPair(modal, {total: 'mAmount', a1: 'mAmount1', a2: 'mAmount2'}, e.target.id); syncPay2();
        });
        pay2Sel.addEventListener('change', syncPay2);
      }
      payPicker(paySel); payPicker(pay2Sel);
      fillCats(t.category); cats = catPicker(catSel, function(){ return mType; }); fillInstall(); sync();
      qs('#mAmount', modal).addEventListener('input', syncSave);
      dateEl.addEventListener('input', syncDay); dateEl.addEventListener('change', syncDay);
      qsa('[data-m-day]', modal).forEach(function(b){ b.addEventListener('click', function(){
        dateEl.value = b.getAttribute('data-m-day');
        dateEl.dispatchEvent(new Event('input', {bubbles: true})); dateEl.dispatchEvent(new Event('change', {bubbles: true}));
      }); });
      qs('#mType', modal).addEventListener('click', function(e){
        var b = e.target.closest('button[data-type]');
        if (!b || b.disabled) return;
        mType = b.getAttribute('data-type');
        qsa('button', qs('#mType', modal)).forEach(function(x){ x.classList.toggle('active', x === b); });
        fillCats(); sync();
        if (resetSuggestion){ resetSuggestion(); qs('#mDesc', modal).dispatchEvent(new Event('input')); }
      });
      catSel.addEventListener('change', syncNewCat);
      var again = qs('#mAgain', modal);
      if (again) again.addEventListener('click', function(e){
        var b = e.target.closest('[data-m-again]'), last = b && findById(State.transactions, b.getAttribute('data-m-again'));
        if (!last) return;
        qsa('button', again).forEach(function(x){ x.setAttribute('aria-pressed', String(x === b)); });
        var amountEl = qs('#mAmount', modal), pay = paymentValue(last);
        amountEl.value = formatMoneyInput(last.amount); qs('#mDesc', modal).value = last.description || '';
        if (findById(payOpts, pay)){ paySel.value = pay; paySel.dispatchEvent(new Event('change', {bubbles: true})); }
        if (findById(expenseCats(), last.category)){ catSel.value = last.category; catSel.dispatchEvent(new Event('change', {bubbles: true})); }
        amountEl.dispatchEvent(new Event('input', {bubbles: true}));
      });
      paySel.addEventListener('change', function(){
        if (paySel.value.indexOf('vale') === 0 && mType === 'expense') catSel.value = 'alimentacao';
        syncNewCat(); sync();
      });
      qs('#mAmount', modal).addEventListener('input', fillInstall);
      if (others) ['input', 'change'].forEach(function(ev){ modal.addEventListener(ev, function(e){ if (!e.target.closest('#mOthers')) others.sync(); }); });
      if (instSel){
        instSel.addEventListener('input', fillInstall);
        modal.addEventListener('change', function(e){ if (e.target.name === 'mIxMode' || e.target.id === 'mDate' || e.target.id === 'mPay') fillInstall(); });
        qs('#mDate', modal).addEventListener('input', fillInstall);
      }
      var salBtn = qs('[data-m-salary]', modal);
      if (salBtn) salBtn.addEventListener('click', function(){
        // Só um popup por vez: fecha este, abre a calculadora e reabre o lançamento com o valor escolhido.
        var draft = {type: 'income', amount: money(qs('#mAmount', modal).value) || '', date: qs('#mDate', modal).value, description: qs('#mDesc', modal).value, category: catSel.value};
        close(null);
        withPart('salary', function(m){ m.salaryIntoPopup(draft); });
      });
      var revBtn = qs('[data-m-reversal]', modal);
      if (revBtn) revBtn.addEventListener('click', function(){ close(null); reverseTx(t.id); });
      var grp = qs('[data-m-group]', modal);
      if (grp) grp.addEventListener('click', function(){ close(null); editInstallmentGroup(t.installment.group); });
      if (t.saved){
        setTimeout(function(){ var el = qs('#mSaved', modal); if (el) el.textContent = t.saved.msg; }, 60);
        var undo = qs('[data-m-undo]', modal);
        if (undo) undo.addEventListener('click', async function(){
          undo.disabled = true;
          if (!(await undoSaved(t.saved.list, true))){ undo.disabled = false; return; }
          qs('#mSaved', modal).textContent = undoneText(t.saved.list);
          qs('.lq-saved', modal).classList.add('undone'); undo.remove();
        });
      }
      var chat = qs('[data-m-chat]', modal);
      if (chat) chat.addEventListener('click', function(){ close(null); openQuickEntry(false); });
    },
    onSubmit: async function(form){
      var amount = money(form.amount.value);
      if (!(amount > 0)) return {error:'Informe um valor maior que zero.'};
      var date = inst ? t.date : (form.date.value || todayKey());
      if (!validDateStr(date)) return {error:'Use uma data entre 1900 e 3000.'};
      var category = form.category.value;
      if (!category){ var firstCat = qs('.cat-pick button', form); if (firstCat) firstCat.focus(); return {error: 'Escolha a categoria.'}; }
      if (category === '__new'){
        var made = await addCategory(form.newCat.value, mType);
        if (made.error) return made;
        category = made.id;
      }
      var tx = {type: mType, amount: amount, category: category, categoryLabel: catLabel(category, mType), date: date, description: form.desc.value.trim()};
      if (mType === 'income'){ tx.paymentMethod = null; tx.cardId = null; tx.voucherId = null; tx.accountId = form.acc ? (form.acc.value || null) : null; }
      else if (!inst){
        if (form.pay.value === 'card:none') return {error:'Cadastre um cartão em “Contas e cartões” primeiro.'};
        applyPayment(tx, form.pay.value);
      }
      var btn = qs('.modal-actions [type=submit]', form);
      if (isEdit){ await saveTxEdit(t, tx, btn); return true; }
      tx.createdAt = Date.now();
      var n = tx.paymentMethod === 'cartao' ? clampInstall(form.install.value) : 1;
      var ex = readInstallExtras(form, 'mIx', n, date, tx.cardId);
      if (n > 1 && ex.start > n) return {error: 'Todas as parcelas dessa compra já venceram. Confira a data da compra.'};
      // Duas formas de pagamento: a segunda leva o valor informado e a primeira fica com o resto, cada uma com as suas parcelas.
      var amount2 = mType === 'expense' && form.amount2 ? money(form.amount2.value) : 0, tx2 = null, n2 = 1, ex2 = null;
      if (amount2 > 0){
        if (!(amount2 < amount)) return {error: 'O valor da segunda forma precisa ser menor que o total da compra.'};
        if (ex.per) return {error: 'Com duas formas de pagamento, informe o total da compra (não o valor da parcela).'};
        if (form.pay2.value === 'card:none') return {error: 'Cadastre um cartão em “Contas e cartões” primeiro.'};
        tx2 = Object.assign({}, tx); applyPayment(tx2, form.pay2.value);
        n2 = tx2.paymentMethod === 'cartao' ? clampInstall(form.install2.value) : 1;
        ex2 = readInstallExtras(form, 'mIx2', n2, date, tx2.cardId);
        if (n2 > 1 && ex2.start > n2) return {error: 'Todas as parcelas da segunda forma já venceram. Confira a data da compra.'};
        tx2.amount = Tx.purchaseTotal(amount2, n2, null);
        amount = money(amount - amount2);
      }
      tx.amount = Tx.purchaseTotal(amount, n, ex.per);
      var parts = expandInstallments(tx, n, ex.start);
      if (tx2) parts = parts.concat(expandInstallments(tx2, n2, ex2.start));
      var o = mType === 'expense' ? readOthers(form) : {};
      if (o.error) return o;
      if (tx2 && (o.forOther || o.splitList)) return {error: 'Pagar por outra pessoa ou dividir ainda não combina com duas formas de pagamento. Registre cada parte separada.'};
      var shares = null;
      if (o.forOther || o.splitList){
        var linked = await attachOthers({tx: tx, parts: parts, desc: tx.description, forOther: o.forOther, splitList: o.splitList, pct: o.pct, priorPaid: o.priorPaid});
        if (linked.error) return linked;
        shares = linked.shares;
      }
      var savedNow = await saveTransactions(parts);
      // Durante a animação o formulário fica travado: um Enter a mais não grava de novo.
      form.setAttribute('inert', '');
      await showSaved(form.closest('.modal'), mType, money(tx.amount + (tx2 ? tx2.amount : 0)));
      if (savedNow[0]) markFresh(savedNow[0].id);
      renderAll();
      var plain = !shares && !o.forOther && !tx2;
      var msg = shares || o.forOther ? othersToast(mType, tx, n, ex.start, shares, o.forOther)
        : tx2 ? 'Gasto de ' + fmtMoney(money(amount + amount2)) + ' registrado em duas formas: ' + fmtMoney(amount) + ' + ' + fmtMoney(amount2) + '.'
        : savedText(mType, tx, n, ex.start);
      if (t.once){ if (plain) savedToast(mType, tx, n, ex.start, savedNow); else toast(msg); return true; }
      return {again: {type: mType, date: date, pay: mType === 'expense' ? form.pay.value : t.pay, acc: mType === 'income' ? tx.accountId : t.acc,
        saved: {msg: msg, list: plain ? savedNow : null}}};
    }
  });
}

// Estorno de uma compra: crédito (valor negativo) ligado à compra, sem apagar nada.
// Cartão: a pessoa escolhe em qual fatura o crédito aparece (fatura fechada → costuma vir na próxima).
// Parcelada: pode estornar também as parcelas futuras, cada uma na fatura dela.
export async function reverseTx(id){
  var t = findById(State.transactions, id);
  if (!t) return;
  var today = todayKey(), card = t.paymentMethod === 'cartao' ? findById(State.cards, t.cardId) : null;
  var group = t.installment ? State.transactions.filter(function(x){ return x.installment && x.installment.group === t.installment.group; }) : [t];
  var plan = reversalPlan(group, State.transactions, today), already = plan.already, charged = plan.charged, base = plan.base;
  var future = plan.future.map(function(f){ return f.tx; }), futureTotal = sumMoney(plan.future, function(f){ return f.left; });
  // Compra parcelada: o banco pode devolver a compra toda de uma vez, numa fatura só, e continuar cobrando as parcelas que faltam
  // (o crédito que passa do valor da fatura abate as seguintes: Cards.creditCarryIn). total = o que ainda pode ser estornado assim.
  var toGo = plan.toGo;
  var hasWhole = !!t.installment && group.some(function(x){ return reversalsOf(State.transactions, x.id).some(function(r){ return r.reversal && r.reversal.whole; }); });
  var canOnce = !!card && !!t.installment && future.length > 0;
  if (t.installment && toGo <= 0.005){ toast('Esta compra já foi estornada por completo.'); return; }
  if (!(base > 0) && !future.length){ toast('Esta compra já foi estornada por completo.'); return; }
  var name = t.installment ? t.installment.baseDescription : (t.description || catLabel(t.category, 'expense'));
  var keys = [];
  if (card){
    var k0 = Cards.txInvoiceKey(t.installment ? (charged[0] || t) : t, card), open = invoiceKeyFor(today, card);
    for (var key = k0; key <= shiftMonthKey(open, 1); key = shiftMonthKey(key, 1)){
      var st = invoiceStatus(card, key);
      keys.push({id: key, label: 'Fatura de ' + invoiceLabel(key, card) + ' (' + st + ')'});
    }
  }
  var a = await openModal({
    title: 'Registrar estorno',
    body: '<p><strong>' + escapeHtml(name) + '</strong> · ' + formatDateBr(purchaseDateOf(t)) + ' · ' + escapeHtml(paymentLabel(t) || 'sem forma de pagamento') +
        (t.installment ? ' · ' + t.installment.total + 'x' : '') + (already ? ' · já estornado ' + fmtMoney(already) : '') + '</p>' +
      (t.installment ? '<p class="card-sub">Parcelas já cobradas: ' + charged.length + ' (' + fmtMoney(sumMoney(charged, function(x){ return x.amount; })) + ') · futuras: ' + future.length +
        ' (' + fmtMoney(futureTotal) + ')</p>' : '') +
      (canOnce ? '<fieldset class="radio-group rv-how"><legend>Como o banco devolveu?</legend>' +
        (hasWhole ? '' : '<label class="check"><input type="radio" name="how" value="each" checked> Parcela por parcela: só o que já foi cobrado</label>') +
        '<label class="check"><input type="radio" name="how" value="once"' + (hasWhole ? ' checked' : '') + '> A compra toda de uma vez, numa fatura só: as parcelas que faltam continuam sendo cobradas</label></fieldset>' +
        '<p class="field-hint rv-once-hint" hidden>O crédito de <strong>' + fmtMoney(toGo) + '</strong> entra na fatura escolhida. O que passar do valor dela abate as próximas, e as ' + future.length + ' parcela(s) que faltam (' + fmtMoney(futureTotal) + ') continuam aparecendo nas faturas, como o banco mostra.</p>' : '') +
      '<div class="field"><label for="rvAmount" id="rvAmountLbl">Valor estornado' + (t.installment ? ' das parcelas já cobradas' : '') + '</label><span class="money-input"><span>R$</span><input id="rvAmount" name="amount" type="text" data-money autocomplete="off" inputmode="numeric" value="' + money(Math.max(0, base)) + '"></span>' +
        '<span class="field-hint">Estorno parcial? Informe só o que voltou.</span></div>' +
      '<div class="field"><label for="rvDate">Data do estorno</label><input id="rvDate" name="date" type="date" min="1900-01-01" max="3000-12-31" value="' + today + '"></div>' +
      (card ? '<div class="field"><label for="rvInv">Em qual fatura o estorno aparece?</label><select id="rvInv" name="inv">' + optionsHtml(keys, invoiceKeyFor(today, card)) + '</select>' +
        '<span class="field-hint">Fatura ainda aberta: o crédito abate nela. Fatura já fechada: o banco costuma lançar o crédito na próxima. Escolha como aparece no app do banco.</span></div>' : '') +
      (future.length ? '<label class="check" id="rvFutureRow"><input type="checkbox" name="future" checked> Estornar também as ' + future.length + ' parcela(s) futura(s) (' + fmtMoney(futureTotal) + '), cada uma na sua fatura</label>' : '') +
      '<p class="field-hint">' + (card ? 'O crédito abate na fatura escolhida e libera o limite.' : t.paymentMethod === 'conta' && t.accountId ? 'O valor volta para o saldo de ' + escapeHtml(accountName(t.accountId)) + '.' : 'O valor volta para onde saiu.') +
        ' A compra continua no histórico, marcada como estornada, e o estorno abate os gastos do mês em que entrou.</p>',
    submitLabel: 'Registrar estorno',
    onOpen: function(modal){
      if (!canOnce) return;
      var amount = qs('#rvAmount', modal);
      function how(){ return (qs('input[name=how]:checked', modal) || {}).value || 'each'; }
      function sync(){
        var once = how() === 'once';
        qs('.rv-once-hint', modal).hidden = !once;
        var fr = qs('#rvFutureRow', modal); if (fr){ fr.hidden = once; if (once) fr.querySelector('input').checked = false; }
        qs('#rvAmountLbl', modal).textContent = once ? 'Valor estornado (a compra toda)' : 'Valor estornado das parcelas já cobradas';
      }
      modal.addEventListener('change', function(e){
        if (e.target.name !== 'how') return;
        amount.value = how() === 'once' ? toGo : base;   // o campo de dinheiro formata sozinho
        sync();
      });
      if (hasWhole) amount.value = toGo;
      sync();
    },
    onSubmit: function(form){
      var once = canOnce && form.how && form.how.value === 'once';
      var v = money(form.amount.value), withFuture = !once && !!(form.future && form.future.checked), limit = once ? toGo : base;
      if (!(v > 0) && !withFuture) return {error: 'Informe o valor estornado.'};
      if (v > limit + 0.001) return {error: 'O estorno não pode passar de ' + fmtMoney(limit) + '.'};
      if (!validDateStr(form.date.value)) return {error: 'Use uma data entre 1900 e 3000.'};
      return {amount: v, date: form.date.value, inv: form.inv ? form.inv.value : null, future: withFuture, once: once};
    }
  });
  if (!a) return;
  function credit(of, amount, date, invKey, label, whole){
    var r = {type: 'expense', amount: -money(amount), category: of.category, categoryLabel: catLabel(of.category, 'expense'), date: date,
      description: (whole ? 'Estorno da compra toda: ' : 'Estorno: ') + label, paymentMethod: of.paymentMethod, accountId: of.accountId || null, cardId: of.cardId || null, voucherId: of.voucherId || null,
      reversal: whole ? {of: of.id, whole: true} : {of: of.id}, createdAt: Date.now()};
    // Sem fatura escolhida (parcelas futuras): o crédito cai na fatura da própria parcela (compra + n−1),
    // não pela data, que no fim do mês pode pular uma fatura.
    if (invKey) r.invoiceKey = invKey;
    else if (card) r.invoiceKey = Cards.txInvoiceKey(of, card);
    if (of.forOther) r.forOther = of.forOther;
    if (of.split) r.split = of.split;
    return r;
  }
  var list = [];
  if (a.amount > 0) list.push(credit(t.installment ? (charged[charged.length - 1] || t) : t, a.amount, a.date, a.inv, name, a.once));
  if (a.future) plan.future.forEach(function(f){ var x = f.tx; list.push(credit(x, f.left, x.date, null, name + ' (' + x.installment.n + '/' + x.installment.total + ')')); });
  await saveTransactions(list);
  renderAll();
  toast('Estorno de ' + fmtMoney(sumMoney(list, function(r){ return -r.amount; })) + ' registrado' + (card && a.inv ? ' na fatura de ' + invoiceLabel(a.inv, card) : '') + (a.once ? '. As parcelas que faltam continuam nas faturas.' : '.'));
}

// Compra parcelada inteira: valor (total ou por parcela), número de parcelas, cartão, data da compra,
// categoria e descrição. As parcelas são refeitas com valores iguais (isso também "redefine" valores
// mudados um a um). Compras com parcelas adiantadas não podem ser refeitas, para não perder o adiantamento.
export async function editInstallmentGroup(groupId){
  var g = installmentGroups().filter(function(x){ return x.id === groupId; })[0];
  if (!g) return;
  if (g.advanced){ toast('Esta compra tem parcelas adiantadas. Para mudar valor ou parcelas, exclua e lance de novo.'); return; }
  var first = g.items[0], sumNow = sumMoney(g.items, function(t){ return t.amount; });
  var cards = State.cards.map(function(c){ return {id: c.id, label: c.name}; });
  var equalNow = splitAmountEqual(g.totalAmount, g.total, g.items);
  // Data da compra: guardada nas compras novas; nas antigas, volta da parcela registrada.
  var purchaseDate = first.purchaseDate || addMonthsIso(first.date, -(first.installment.n - 1));
  await openModal({
    title: 'Editar compra parcelada',
    body: '<div class="field"><label for="gDesc">Descrição</label><input id="gDesc" name="desc" type="text" maxlength="80" value="' + escapeHtml(g.name) + '"></div>' +
      '<div class="field"><label for="gCat">Categoria</label><select id="gCat" name="cat">' + optionsHtml(catOptions(expenseCats()), g.category) + '</select></div>' +
      '<div class="field"><label for="gCard">Cartão</label><select id="gCard" name="card">' + optionsHtml(cards, g.cardId) + '</select></div>' +
      '<div class="field"><label for="gAmount">Valor</label><span class="money-input"><span>R$</span><input id="gAmount" name="amount" type="text" data-money autocomplete="off" inputmode="numeric" value="' + g.totalAmount + '"></span></div>' +
      '<div class="field"><label for="gInstall">Parcelas</label>' + installStepperHtml('gInstall', 'install') + '<span class="field-hint tabular" id="gHint"></span>' + installExtrasHtml('gIx') + '</div>' +
      '<div class="field"><label for="gDate">Data da compra</label><input id="gDate" name="date" type="date" min="1900-01-01" max="3000-12-31" value="' + escapeHtml(purchaseDate) + '">' +
        '<span class="field-hint">As parcelas que já venceram contam como pagas, pela data da compra e pelo cartão.</span></div>' +
      (equalNow ? '' : '<p class="tip-box">Algumas parcelas têm valores diferentes (soma atual: ' + fmtMoney(sumNow) + '). Salvar divide o valor igualmente de novo.</p>') +
      '<p class="field-hint">As parcelas desta compra são refeitas com valores iguais. Pagamentos de fatura já marcados não mudam.</p>',
    submitLabel: 'Salvar compra',
    onOpen: function(modal){
      qs('#gInstall', modal).value = g.total;
      function hint(){ qs('#gHint', modal).textContent = installSummary(modal, 'gIx', clampInstall(qs('#gInstall', modal).value), money(qs('#gAmount', modal).value), qs('#gDate', modal).value, qs('#gCard', modal).value); }
      modal.addEventListener('input', hint); modal.addEventListener('change', hint); hint();
    },
    onSubmit: async function(form){
      var n = clampInstall(form.install.value), typed = money(form.amount.value);
      if (!(typed > 0)) return {error: 'Informe um valor maior que zero.'};
      if (n < 2) return {error: 'Uma compra parcelada tem pelo menos 2 parcelas. Para à vista, exclua e lance de novo.'};
      if (!validDateStr(form.date.value)) return {error: 'Use uma data entre 1900 e 3000.'};
      var ex = readInstallExtras(form, 'gIx', n, form.date.value, form.card.value);
      if (ex.start > n) return {error: 'Todas as parcelas dessa compra já venceram. Confira a data da compra.'};
      var base = form.desc.value.trim() || catLabel(form.cat.value, 'expense');
      var tx = {type: 'expense', amount: Tx.purchaseTotal(typed, n, ex.per), category: form.cat.value, categoryLabel: catLabel(form.cat.value, 'expense'),
        date: form.date.value, description: base, paymentMethod: 'cartao', cardId: form.card.value, accountId: null, voucherId: null, createdAt: first.createdAt || Date.now()};
      if (first.forOther) tx.forOther = first.forOther;
      if (first.split) tx.split = first.split;
      var fresh = Tx.expandPurchase(tx, n, groupId, base, ex.start);
      await Store.removeMany(k(), 'transactions', g.items.map(function(t){ return t.id; }));
      State.transactions = State.transactions.filter(function(t){ return !(t.installment && t.installment.group === groupId); });
      State.transactions = (await Store.addMany(k(), 'transactions', fresh)).concat(State.transactions);
      if (first.forOther){
        var r = findById(State.receivables, first.forOther.receivableId);
        if (r){
          var patch = {totalAmount: sumMoney(fresh, function(t){ return t.amount; }), installments: fresh.length, installmentAmount: fresh[fresh.length - 1].amount, cardId: tx.cardId};
          await Store.update(k(), 'receivables', r.id, patch); Object.assign(r, patch);
        }
      }
      sortTransactions(); renderAll();
      toast('Compra atualizada: ' + n + 'x' + (ex.start > 1 ? ' a partir da ' + ex.start + 'ª' : '') + '.');
      return true;
    }
  });
}
export function splitAmountEqual(total, n, items){
  var parts = splitAmount(total, n);
  return items.every(function(t){ return Math.abs(t.amount - parts[t.installment.n - 1]) < 0.005; });
}

// Na compra parcelada, categoria e descrição mudam em todas as parcelas; o valor muda só na parcela editada.
export async function saveTxEdit(t, patch, btn){
  if (t.installment){
    var base = patch.description || catLabel(patch.category, 'expense');
    var group = State.transactions.filter(function(x){ return x.installment && x.installment.group === t.installment.group; });
    var delta = money(patch.amount - t.amount);
    var edits = group.map(function(x){
      var p = {category: patch.category, categoryLabel: patch.categoryLabel, description: base + ' (' + x.installment.n + '/' + x.installment.total + ')',
        installment: Object.assign({}, x.installment, {baseDescription: base, totalAmount: money(Number(x.installment.totalAmount) + delta)})};
      if (x.id === t.id) p.amount = patch.amount;
      return {id: x.id, partial: p, x: x};
    });
    await Store.updateMany(k(), 'transactions', edits);
    edits.forEach(function(e){ Object.assign(e.x, e.partial); });
  } else {
    await Store.update(k(), 'transactions', t.id, patch);
    Object.assign(t, patch);
  }
  sortTransactions();
  await showDone(btn);
  markFresh(t.id);
  renderAll();
  toast('Lançamento atualizado.');
}

// Personalizar categorias: nome, emoji e cor de todas (padrão e criadas), criar e excluir.
// As padrão personalizadas ficam salvas com o mesmo id (isDefault) e podem voltar ao original.
export function firstEmoji(text){
  text = String(text || '').trim();
  if (!text) return '';
  if (window.Intl && Intl.Segmenter){ var it = new Intl.Segmenter('pt-BR', {granularity: 'grapheme'}).segment(text)[Symbol.iterator]().next(); return it.value ? it.value.segment : ''; }
  return Array.from(text)[0];
}
export function toHex(color){
  var v = resolveVar(color);
  return /^#[0-9a-f]{6}$/i.test(v) ? v : '#6b7280';
}
export async function manageCategories(){
  var editing = null;   // {id, type, label, emoji, color, isNew, isDefault}
  function saved(id){ return findById(State.categories, id); }
  function rowHtml(c, type){
    var custom = !c.isDefault;
    return '<div class="list-row cat-row">' + catBadge(c.id, type) +
      '<div class="tx-main"><div class="tx-desc">' + escapeHtml(c.label) + '</div><div class="tx-meta">' + (custom ? 'Criada por você' : (saved(c.id) ? 'Padrão personalizada' : 'Padrão')) + '</div></div>' +
      '<button class="tx-del tx-edit" type="button" data-cat-edit="' + escapeHtml(c.id) + '" data-type="' + type + '" aria-label="Personalizar ' + escapeHtml(c.label) + '" title="Personalizar">' + icon('edit') + '</button>' +
      (custom ? '<button class="tx-del" type="button" data-cat-del="' + escapeHtml(c.id) + '" aria-label="Excluir ' + escapeHtml(c.label) + '" title="Excluir">' + icon('trash') + '</button>' : '<span class="tx-del-space" aria-hidden="true"></span>') +
      '</div>';
  }
  function editorHtml(){
    var e = editing;
    return '<div class="cat-editor" role="group" aria-label="' + (e.isNew ? 'Nova categoria' : 'Personalizar ' + escapeHtml(e.label)) + '">' +
      '<div class="cat-editor-head"><span class="cat-badge cat-badge-lg" id="cePreview" style="--cat:' + escapeHtml(e.color) + '" aria-hidden="true">' + categoryIcon(e) + '</span>' +
        '<div class="field"><label for="ceName">Nome</label><input id="ceName" type="text" maxlength="30" value="' + escapeHtml(e.label) + '" placeholder="Ex: Pets, Academia"></div></div>' +
      '<fieldset class="picker"><legend>Emoji</legend><div class="emoji-grid">' + Cats.PICKER_EMOJIS.map(function(em){
          return '<button type="button" class="emoji-opt" data-emoji="' + em + '" aria-pressed="' + (em === e.emoji) + '" aria-label="Usar ' + em + '">' + em + '</button>';
        }).join('') + '</div>' +
        '<label class="emoji-custom" for="ceEmoji">Ou digite qualquer emoji:</label><input id="ceEmoji" class="emoji-input" type="text" maxlength="16" value="' + escapeHtml(e.emoji) + '"></fieldset>' +
      '<fieldset class="picker"><legend>Cor</legend><div class="color-grid">' + Cats.PICKER_COLORS.map(function(col){
          return '<button type="button" class="color-opt" data-color="' + col + '" style="--swatch:' + col + '" aria-pressed="' + (col === toHex(e.color)) + '" aria-label="Cor ' + col + '"></button>';
        }).join('') + '<label class="color-custom"><input type="color" id="ceColor" value="' + toHex(e.color) + '"> Outra cor</label></div></fieldset>' +
      '<div class="card-actions">' +
        '<button class="btn btn-primary btn-sm" type="button" data-cat-save>' + (e.isNew ? 'Criar categoria' : 'Salvar') + '</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-cat-cancel>Cancelar</button>' +
        (e.isDefault && saved(e.id) ? '<button class="btn btn-ghost btn-sm" type="button" data-cat-reset>Voltar ao padrão</button>' : '') +
      '</div></div>';
  }
  function section(type, title){
    var list = type === 'income' ? incomeCats() : expenseCats();
    return '<section class="cat-section"><h4>' + title + '</h4>' +
      list.map(function(c){ return editing && !editing.isNew && editing.id === c.id && editing.type === type ? editorHtml() : rowHtml(c, type); }).join('') +
      (editing && editing.isNew && editing.type === type ? editorHtml() :
        '<button class="btn btn-ghost btn-sm cat-new" type="button" data-cat-new="' + type + '">' + icon('plus') + 'Nova categoria de ' + (type === 'income' ? 'ganho' : 'gasto') + '</button>') +
      '</section>';
  }
  function bodyHtml(){
    return section('expense', 'Gastos') + section('income', 'Ganhos') +
      '<p class="field-hint">A mesma categoria vale no “Extrato” e no “Orçamento”. Ao excluir uma categoria criada por você, os lançamentos continuam guardados com o nome dela.</p>';
  }
  await openModal({
    title: 'Personalizar categorias', wide: true,
    body: '<div id="catManageBody">' + bodyHtml() + '</div>',
    submitLabel: null, cancelLabel: 'Fechar',
    onOpen: function(root){
      var body = qs('#catManageBody', root);
      var err = qs('[data-modal-error]', root);
      function redraw(focusSel){
        body.innerHTML = bodyHtml();
        var f = focusSel && qs(focusSel, body);
        if (f){ autoFocus(f); if (f.select && document.activeElement === f) f.select(); }
      }
      function setLook(patch){
        Object.assign(editing, patch);
        var prev = qs('#cePreview', body);
        prev.innerHTML = categoryIcon(editing);
        prev.style.setProperty('--cat', editing.color);
        qsa('.emoji-opt', body).forEach(function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-emoji') === editing.emoji)); });
        qsa('.color-opt', body).forEach(function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-color') === toHex(editing.color))); });
      }
      async function save(){
        var name = qs('#ceName', body).value.trim();
        var problem = categoryNameProblem(name, editing.type, editing.isNew ? undefined : editing.id);
        if (problem){ err.textContent = problem; qs('#ceName', body).focus(); return; }
        if (!editing.emoji){ err.textContent = 'Escolha um emoji.'; return; }
        err.textContent = '';
        var look = {emoji: editing.emoji, color: editing.color};
        if (editing.isNew){
          await addCategory(name, editing.type, look);
        } else if (editing.isDefault){
          var doc = {label: name, type: editing.type, emoji: look.emoji, color: look.color, isDefault: true, updatedAt: Date.now()};
          await Store.put(k(), 'categories', editing.id, doc);
          State.categories = State.categories.filter(function(c){ return c.id !== editing.id; }).concat([Object.assign({id: editing.id}, doc)]);
        } else {
          var patch = {label: name, emoji: look.emoji, color: look.color};
          await Store.update(k(), 'categories', editing.id, patch);
          Object.assign(saved(editing.id), patch);
        }
        var msg = editing.isNew ? 'Categoria “' + name + '” criada.' : 'Categoria “' + name + '” atualizada.';
        editing = null;
        redraw();
        populateCategorySelect(document.getElementById('txCategory').value);
        renderAll();
        toast(msg);
      }
      root.addEventListener('click', async function(e){
        var b;
        if ((b = e.target.closest('[data-cat-edit]'))){
          var c = findById(b.getAttribute('data-type') === 'income' ? incomeCats() : expenseCats(), b.getAttribute('data-cat-edit'));
          editing = {id: c.id, type: b.getAttribute('data-type'), label: c.label, emoji: c.emoji, color: c.color, isDefault: !!c.isDefault};
          err.textContent = ''; redraw('#ceName'); return;
        }
        if ((b = e.target.closest('[data-cat-new]'))){
          var type = b.getAttribute('data-cat-new');
          editing = {type: type, label: '', emoji: Cats.DEFAULT_EMOJI, color: CUSTOM_COLORS[State.categories.length % CUSTOM_COLORS.length], isNew: true};
          err.textContent = ''; redraw('#ceName'); return;
        }
        if ((b = e.target.closest('[data-emoji]'))){ setLook({emoji: b.getAttribute('data-emoji')}); qs('#ceEmoji', body).value = editing.emoji; return; }
        if ((b = e.target.closest('[data-color]'))){ setLook({color: b.getAttribute('data-color')}); qs('#ceColor', body).value = editing.color; return; }
        if (e.target.closest('[data-cat-cancel]')){ editing = null; err.textContent = ''; redraw(); return; }
        if (e.target.closest('[data-cat-save]')){ await save(); return; }
        if (e.target.closest('[data-cat-reset]')){
          var id = editing.id;
          await Store.remove(k(), 'categories', id);
          State.categories = State.categories.filter(function(x){ return x.id !== id; });
          editing = null; redraw(); populateCategorySelect(document.getElementById('txCategory').value); renderAll();
          toast('Categoria voltou ao padrão.');
          return;
        }
        if ((b = e.target.closest('[data-cat-del]'))){
          var del = b.getAttribute('data-cat-del');
          await Store.remove(k(), 'categories', del);
          State.categories = State.categories.filter(function(x){ return x.id !== del; });
          redraw(); populateCategorySelect(); renderAll();
        }
      });
      root.addEventListener('input', function(e){
        if (!editing) return;
        if (e.target.id === 'ceEmoji'){ var em = firstEmoji(e.target.value); if (em) setLook({emoji: em}); }
        if (e.target.id === 'ceColor') setLook({color: e.target.value});
      });
      // Enter no nome salva, em vez de enviar o formulário do popup.
      root.addEventListener('keydown', function(e){
        if (e.key === 'Enter' && editing && (e.target.id === 'ceName' || e.target.id === 'ceEmoji')){ e.preventDefault(); save(); }
      });
    }
  });
}

// Aviso de “registrado” com a categoria (para conferir) e “Desfazer”, que apaga o que acabou de ser salvo.
function savedText(type, tx, n, start){
  return (type === 'expense' ? 'Gasto' : 'Ganho') + ' de ' + fmtMoney(tx.amount) + (n > 1 ? ' em ' + n + 'x' + (start > 1 ? ' (a partir da ' + start + 'ª)' : '') : '') +
    ' em ' + catLabel(tx.category, type, tx.categoryLabel) + ' registrado.';
}
export function savedToast(type, tx, n, start, saved, extra){
  toastAction(savedText(type, tx, n, start) + (extra || ''), 'Desfazer', function(){ undoSaved(saved); });
}
function undoneText(list){ return list.length > 1 ? 'Lançamentos desfeitos.' : 'Lançamento desfeito.'; }
// quiet: quem chamou mostra o resultado. Devolve true quando desfez.
export async function undoSaved(list, quiet){
  var ids = (list || []).map(function(t){ return t.id; });
  if (!ids.length) return false;
  try { await Store.removeMany(k(), 'transactions', ids); }
  catch(e){ toast((e && e.userMessage) || 'Não deu para desfazer agora.'); return false; }
  State.transactions = State.transactions.filter(function(t){ return ids.indexOf(t.id) < 0; });
  renderAll();
  if (!quiet) toast(undoneText(ids));
  return true;
}

/* ---------- Compras parceladas ---------- */
export async function saveTransactions(list){
  // Numa ida só ao servidor (ex.: as 12 parcelas de uma compra).
  var saved = await Store.addMany(k(), 'transactions', list);
  State.transactions = saved.concat(State.transactions);
  sortTransactions();
  checkBudgetAlerts(saved);
  return saved;
}

// Aviso do planejamento: um popup (não fica na tela) quando uma categoria do mês chega à porcentagem escolhida (padrão 90%) ou passa
// dele. Cada categoria avisa uma vez por nível no mês (perto → passou); fechar o popup basta, ele não volta sozinho.
// Dispara depois de um gasto novo e uma vez ao abrir o app (para o que já estava perto).
export function checkBudgetAlerts(newTx){
  var cur = monthBounds(0).key, touched = {};
  (newTx || []).forEach(function(t){ if (t.type === 'expense' && isPersonal(t) && Tx.monthOf(t) === cur) touched[t.category] = true; });
  if (Object.keys(touched).length) showBudgetPopup(touched);
}
// only: categorias a considerar ({id: true}); sem isso, todas (abertura do app).
export function showBudgetPopup(only, tries){
  var root = document.getElementById('modalRoot');
  if (!State.session || !root) return;
  // No meio do tutorial, o aviso abriria por baixo dele: espera terminar.
  if (document.body.classList.contains('tut-open')){ setTimeout(function(){ showBudgetPopup(only, tries); }, 1000); return; }
  // Lançando vários seguidos: o aviso espera a pessoa fechar a janela, sem desistir.
  if (!root.hidden && qs('.modal-entry', root)){ setTimeout(function(){ showBudgetPopup(only, tries); }, 400); return; }
  // Já tem um popup aberto: espera um pouco em vez de fechar o outro.
  if (!root.hidden){ if ((tries || 0) < 20) setTimeout(function(){ showBudgetPopup(only, (tries || 0) + 1); }, 400); return; }
  var cur = monthBounds(0).key, prefs = getPrefs().budgetAlertSeen || {}, seen = prefs[cur] || {};
  var plan = {};
  expenseCats().forEach(function(c){ var l = budgetLimit(cur, c.id); if (l > 0) plan[c.id] = l; });
  var pctSet = alertPercent(getPrefs().budgetAlertPct);
  var alerts = budgetAlerts(expenseCategoryTotals(cur), plan, pctSet / 100).filter(function(x){ return (!only || only[x.cat]) && seen[x.cat] !== x.level; });
  if (!alerts.length) return;
  // Marca como avisado já: o popup aparece uma vez por nível.
  var next = {}; Object.keys(prefs).forEach(function(m){ if (m >= cur) next[m] = prefs[m]; });
  next[cur] = Object.assign({}, seen);
  alerts.forEach(function(x){ next[cur][x.cat] = x.level; });
  setPref('budgetAlertSeen', next);
  var over = alerts.filter(function(x){ return x.level === 'over'; }).length;
  openModal({
    title: over ? 'Você passou do orçamento' : 'Perto do limite do orçamento',
    submitLabel: 'Ver orçamento', cancelLabel: 'Fechar',
    body: '<p class="field-hint">Categorias deste mês que chegaram a ' + pctSet + '% do limite ou passaram dele:</p><ul class="ba-list">' + alerts.map(function(x){
      var pct = Math.round(x.pct * 100);
      return '<li class="ba-row ' + x.level + '"><span class="ba-name">' + catBadge(x.cat, 'expense') + escapeHtml(catLabel(x.cat, 'expense')) + '</span>' +
        '<span class="tabular ba-val">' + (x.level === 'over' ? 'passou ' + fmtMoney(x.spent - x.limit) : 'restam ' + fmtMoney(x.limit - x.spent)) + ' · ' + pct + '%</span>' +
        '<span class="ba-bar"><span style="width:' + Math.min(100, pct) + '%"></span></span></li>';
    }).join('') + '</ul>',
    onSubmit: function(){ return {go: true}; }
  }).then(function(r){ if (r && r.go) showTab('limites'); });
}
export function installmentRowHtml(g, withCard){
  var pct = g.total > 0 ? g.done / g.total : 0;
  return '<div class="debt-card">' +
    '<div class="budget-top"><h4>' + escapeHtml(g.name) + '</h4><span class="pill">' + g.total + 'x' + (withCard && g.card ? ' · ' + escapeHtml(g.card.name) : '') + '</span></div>' +
    '<div class="progress"><span style="width:' + (pct*100) + '%; background:var(--good)"></span></div>' +
    '<div class="debt-figs"><span class="tabular">Parcela ' + Math.min(g.total, g.done) + ' de ' + g.total + ' · ' + fmtMoney(g.perInstallment) + '</span><span class="tabular">Falta: ' + fmtMoney(g.remaining) + '</span></div>' +
    '<span class="tx-meta">Compra de ' + fmtMoney(g.totalAmount) + (g.before ? ' · ' + g.before + ' paga(s) antes do cadastro' : '') + (g.advanced ? ' · ' + g.advanced + ' parcela(s) adiantada(s)' : '') + (g.future.length ? ' · última parcela em ' + formatDateFull(g.lastDate) : '') + '</span>' +
    '<div class="card-actions">' + (g.future.length ? '<button class="btn btn-ghost btn-sm" type="button" data-adv-group="' + escapeHtml(g.id) + '">Adiantar pagamento</button>' : '<span class="status-pill good">Quitada</span>') + '</div>' +
    '</div>';
}

export async function advanceInstallments(groupId){
  var g = installmentGroups().filter(function(x){ return x.id === groupId; })[0];
  if (!g || !g.future.length) return;
  var R = g.future.length;
  var counts = [];
  for (var i=R;i>=1;i--) counts.push({id: String(i), label: i === R ? 'Todas as ' + R + ' restantes' : i + ' parcela(s)'});
  function totalFor(n){ return sumMoney(g.future.slice(R - n), function(t){ return t.amount; }); }
  var r = await openModal({
    title: 'Adiantar pagamento',
    body: '<p>“' + escapeHtml(g.name) + '”: faltam ' + R + ' parcela(s) de ' + fmtMoney(g.perInstallment) + ', total de ' + fmtMoney(g.remaining) + '. As últimas parcelas são as adiantadas.</p>' +
      '<div class="field"><label for="advCount">Quantas parcelas quer adiantar?</label><select id="advCount" name="count">' + optionsHtml(counts, String(R)) + '</select></div>' +
      '<p>Valor sem desconto: <strong id="advTotal" class="tabular">' + fmtMoney(g.remaining) + '</strong></p>' +
      '<fieldset class="radio-group"><legend>Teve desconto adiantando o pagamento?</legend>' +
        '<label class="check"><input type="radio" name="disc" value="sim"> Sim</label>' +
        '<label class="check"><input type="radio" name="disc" value="nao" checked> Não</label>' +
      '</fieldset>' +
      '<div class="field" id="advPaidField" hidden><label for="advPaid">Quanto você pagou?</label><span class="money-input"><span>R$</span><input id="advPaid" name="paid" type="text" data-money autocomplete="off" inputmode="numeric"></span></div>' +
      '<div class="tip-box" id="advTip"><strong>Dica: veja se compensa.</strong> Sem desconto, adiantar não gera economia: o dinheiro sai antes e deixa de render até a data das parcelas. Costuma valer a pena só se você precisa liberar limite do cartão. Se a compra tem juros, peça o abatimento: o Código de Defesa do Consumidor (art. 52, §2º) garante a redução proporcional dos juros para quem antecipa o pagamento.</div>' +
      '<p class="field-hint">O valor pago entra na fatura atual do cartão' + (g.card ? ' ' + escapeHtml(g.card.name) : '') + '.</p>',
    submitLabel: 'Adiantar',
    onOpen: function(modal){
      function sync(){
        var n = Number(qs('#advCount', modal).value);
        qs('#advTotal', modal).textContent = fmtMoney(totalFor(n));
        var yes = qs('input[name=disc][value=sim]', modal).checked;
        qs('#advPaidField', modal).hidden = !yes;
        qs('#advTip', modal).hidden = yes;
      }
      modal.addEventListener('change', sync);
      sync();
    },
    onSubmit: function(form){
      var n = Number(form.count.value);
      var total = money(totalFor(n));
      var yes = form.disc.value === 'sim';
      var paid = yes ? money(form.paid.value) : total;
      if (yes && !(paid > 0)) return {error:'Informe quanto você pagou com o desconto.'};
      if (yes && paid >= total) return {error:'Com desconto, o valor pago precisa ser menor que ' + fmtMoney(total) + '. Se não teve desconto, marque “Não”.'};
      return {n: n, total: total, paid: paid};
    }
  });
  if (!r || !r.n) return;
  var toRemove = g.future.slice(R - r.n);
  var ids = toRemove.map(function(t){ return t.id; });
  var adv = {type:'expense', amount: r.paid, category: g.category, categoryLabel: catLabel(g.category, 'expense'), date: todayKey(),
    description: g.name + ' (adiantamento de ' + r.n + ' parcela' + (r.n > 1 ? 's' : '') + ')', paymentMethod:'cartao', cardId: g.cardId,
    installmentAdvance: {group: g.id, count: r.n, original: r.total, discount: money(r.total - r.paid)}, createdAt: Date.now()};
  // A2-02: o adiantamento herda de quem é a compra (forOther / split); a conta é do domínio.
  Object.assign(adv, Tx.advanceFields(g, toRemove.map(function(t){ return t.installment.n; }), r.paid));
  await Store.removeMany(k(), 'transactions', ids);
  State.transactions = State.transactions.filter(function(t){ return ids.indexOf(t.id) < 0; });
  await saveTransactions([adv]);
  renderAll();
  toast(r.total > r.paid ? 'Adiantamento registrado. Você economizou ' + fmtMoney(r.total - r.paid) + '!' : 'Adiantamento de ' + fmtMoney(r.paid) + ' registrado.');
}
