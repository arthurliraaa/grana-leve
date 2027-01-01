/*
 * Conferir a fatura (botão em cada cartão): achar o que faltou anotar sem comparar linha por linha.
 * Sem arquivo: digita o total que o banco mostra, vê a diferença e marca o que já conferiu (as marcas ficam guardadas).
 * Com o arquivo da fatura (PDF, OFX ou CSV, lido só neste aparelho): o app separa o que falta, o que só está no app, o que
 * tem outro valor e o que está na fatura vizinha. Nada é gravado sem a pessoa tocar. Regras em domain/reconcile.js.
 */
import {purchaseDateOf} from '../domain/transactions.js';
import {fmtMoney, money, sumMoney} from '../domain/money.js';
import {formatDateBr, todayKey, shiftMonthKey, toDateKey, parseDate} from '../domain/dates.js';
import * as Cards from '../domain/cards.js';
import {findById} from '../domain/util.js';
import {validateNewTransaction} from '../domain/validate.js';
import {decodeBytes, parseOfx, parseCsv, detectCsvLayout, csvItems, parsePdfLines, buildDrafts, learnCategories, MAX_BYTES} from '../domain/statement.js';
import {reconcileInvoice, explainDiff} from '../domain/reconcile.js';
import {readPdfLines, MAX_PDF_BYTES} from './pdf-read.js';
import {Store} from '../data/store.js';
import {getPrefs, setPref} from '../data/session.js';
import {qs, escapeHtml, toast, toastAction, autoFocus} from './dom.js';
import {openModal} from './modal.js';
import {State, k, catLabel, expenseCats, incomeCats, sortTransactions} from './state.js';
import {openTxModal, saveTransactions} from './tx-edit.js';
import {renderAll} from './shell.js';

var session = null;   // {cardId, key, file: {name, kind, raw, invert} | null}: sobrevive a abrir um lançamento e voltar

function addDays(iso, n){ var d = parseDate(iso); d.setDate(d.getDate() + n); return toDateKey(d); }
function appItem(t){
  return {id: t.id, date: t.date, shown: purchaseDateOf(t), value: Number(t.amount) || 0, description: t.description || catLabel(t.category, t.type, t.categoryLabel),
    installment: t.installment ? {n: Number(t.installment.n), total: Number(t.installment.total)} : null};
}
function itemsOf(card, key){ return Cards.invoiceItems(State.transactions, card, key).map(appItem).sort(function(a, b){ return a.shown.localeCompare(b.shown); }); }

/* ---------- Guardado neste aparelho: total digitado e o que já foi marcado ---------- */
function saved(){ return (getPrefs().invoiceCheck || {})[session.cardId + ':' + session.key] || {total: '', ticks: {}}; }
function store(patch){
  var all = Object.assign({}, getPrefs().invoiceCheck || {}), id = session.cardId + ':' + session.key;
  all[id] = Object.assign({at: Date.now()}, saved(), patch);
  all[id].at = Date.now();
  Object.keys(all).sort(function(a, b){ return (all[b].at || 0) - (all[a].at || 0); }).slice(24).forEach(function(old){ delete all[old]; });
  setPref('invoiceCheck', all);
}

/* ---------- Arquivo do banco ---------- */
async function readFile(f, askPassword){
  if (f.size > MAX_PDF_BYTES) return {error: 'Arquivo grande demais (máximo de 10 MB).'};
  var bytes = new Uint8Array(await f.arrayBuffer()), kind, raw;
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46){
    var pdf;
    try { pdf = await readPdfLines(bytes, askPassword); }
    catch(ex){
      if (ex && ex.message === 'cancelled') return {error: 'Leitura cancelada.'};
      if (ex && ex.message === 'offline') return {error: 'Não foi possível carregar o leitor de PDF agora. Verifique a internet ou use o OFX ou o CSV do banco.'};
      return {error: 'Não consegui ler este PDF. Prefira o OFX ou o CSV gerado no banco.'};
    }
    kind = 'pdf'; raw = parsePdfLines(pdf.lines, {today: todayKey()}).items;
  } else {
    if (f.size > MAX_BYTES) return {error: 'Arquivo grande demais (máximo de 2 MB). Exporte só um mês.'};
    var text = decodeBytes(bytes);
    if (/<OFX>|OFXHEADER/i.test(text.slice(0, 4000))){ kind = 'ofx'; raw = parseOfx(text).items; }
    else {
      var layout = detectCsvLayout(parseCsv(text).rows);
      if (!layout) return {error: 'Não reconheci as colunas de data e valor. Use um OFX, um PDF ou um CSV com data e valor.'};
      kind = 'csv'; raw = csvItems(layout, layout.map, false).items;
    }
  }
  if (!raw.length) return {error: 'Não encontrei lançamentos neste arquivo. PDF que é só imagem (escaneado) não dá para ler.'};
  // Numa fatura quase tudo é compra: se a maioria veio positiva, o arquivo usa “positivo = gasto” (o app usa o contrário).
  var invert = kind !== 'ofx' && raw.filter(function(i){ return i.amount > 0; }).length > raw.length / 2;
  return {file: {name: f.name, kind: kind, raw: raw, invert: invert}};
}
function bankItems(file){
  var items = file.raw.map(function(i){ return {id: i.id, date: i.date, name: i.name, amount: file.invert ? -i.amount : i.amount}; });
  return buildDrafts(items, {isCard: true, existing: [], learned: learnCategories(State.transactions),
    validCategory: function(type, id){ return (type === 'income' ? incomeCats() : expenseCats()).some(function(c){ return c.id === id; }); }})
    .filter(function(d){ return d.ignore !== 'pagamento da fatura'; })
    .map(function(d){ return {key: d.key, date: d.date, value: d.type === 'expense' ? d.amount : -d.amount, description: d.description, category: d.category}; });
}
function compare(card, key){
  var elsewhere = [];
  // As faturas vizinhas (compra perto do fechamento) e as parcelas das seguintes (o banco pode cobrar várias de uma vez).
  Cards.invoiceKeys(State.transactions, card).forEach(function(other){
    if (other === key) return;
    var near = other === shiftMonthKey(key, -1) || other === shiftMonthKey(key, 1);
    itemsOf(card, other).forEach(function(a){ if (near || (a.installment && other > key)) elsewhere.push(Object.assign(a, {key: other})); });
  });
  var bank = bankItems(session.file);
  return reconcileInvoice(bank, itemsOf(card, key), {from: addDays(Cards.invoiceDates(shiftMonthKey(key, -1), card).closing, -5),
    to: addDays(Cards.invoiceDates(key, card).closing, 3), elsewhere: elsewhere, advances: Cards.invoiceAdvances(card, key)});
}
// Uma data que caia nesta fatura: hoje, se ela é a de hoje; senão a véspera do fechamento.
function dateInside(card, key){ var t = todayKey(); return Cards.invoiceKeyFor(t, card) === key ? t : addDays(Cards.invoiceDates(key, card).closing, -1); }

/* ---------- Telas ---------- */
function line(date, desc, value, extra, action, cls){
  return '<li class="rc-row' + (cls ? ' ' + cls : '') + '"><span class="rc-what"><span class="rc-desc">' + escapeHtml(desc) + '</span><small>' + formatDateBr(date) + (extra ? ' · ' + extra : '') + '</small></span>' +
    '<span class="rc-val tabular">' + fmtMoney(value) + '</span>' + (action || '') + '</li>';
}
function openBtn(id, label){ return '<button type="button" class="btn btn-ghost btn-sm" data-rc-open="' + escapeHtml(id) + '">' + (label || 'Abrir') + '</button>'; }
function block(title, rows, hint, tools, open){
  if (!rows.length) return '';
  return '<details class="rc-block"' + (open === false ? '' : ' open') + '><summary>' + title + ' <span class="rc-count">' + rows.length + '</span></summary>' +
    (hint ? '<p class="field-hint">' + hint + '</p>' : '') + '<ul class="rc-list">' + rows.join('') + '</ul>' + (tools || '') + '</details>';
}
function diffText(diff){
  return Math.abs(diff) < 0.005 ? '<strong class="pos-text">O total bate com o banco.</strong>' :
    diff > 0 ? 'Faltam no app <strong class="tabular">' + fmtMoney(diff) + '</strong>.' : 'Há <strong class="tabular">' + fmtMoney(-diff) + '</strong> a mais no app.';
}
function totalsHtml(bank, app){ return '<dl class="rc-totals"><div><dt>No banco</dt><dd class="tabular">' + bank + '</dd></div><div><dt>No app</dt><dd class="tabular">' + fmtMoney(app) + '</dd></div></dl>'; }

function fileHtml(card, key){
  var r = compare(card, key);
  session.result = r;
  var missing = r.onlyBank.filter(function(b){ return b.value > 0; });
  return '<p class="rc-file-name">Comparando com <strong>' + escapeHtml(session.file.name) + '</strong>. <button type="button" class="linklike" data-rc-clear>Tirar o arquivo</button></p>' +
    (session.file.kind === 'pdf' ? '<p class="is-tip is-warn" role="note"><strong>Leitura aproximada do PDF.</strong> Confira datas e valores antes de adicionar.</p>' : '') +
    totalsHtml(fmtMoney(r.bankTotal), r.appTotal) + '<p class="rc-diff" aria-live="polite">' + diffText(r.diff) +
      // A diferença é o saldo de tudo: sem avisar, ela parece não bater com a soma do que falta.
      (r.onlyApp.length || r.differ.length ? ' <small>É o saldo: já desconta o que só está no app e as diferenças de valor.</small>' : '') + '</p>' +
    block('Falta no app', r.onlyBank.map(function(b){
      return line(b.date, b.description || 'Sem descrição', b.value, b.value > 0 ? escapeHtml(catLabel(b.category, 'expense')) : 'crédito: se você antecipou, registre em “Pagar fatura → Adiantei uma parte”; se foi estorno, dentro da compra',
        b.value > 0 ? '<button type="button" class="btn btn-primary btn-sm" data-rc-add="' + b.key + '">Adicionar</button>' : '');
    }), 'Está no banco e não está nesta fatura no app. Uma parcela adicionada aqui entra sozinha: para criar as próximas, use o botão +.',
      missing.length > 1 ? '<button type="button" class="btn btn-ghost btn-sm" data-rc-add-all>Adicionar os ' + missing.length + ' (' + fmtMoney(sumMoney(missing, function(b){ return b.value; })) + ')</button>' : '') +
    block('Valor diferente', r.differ.map(function(p){ return line(p.app.shown, p.app.description, p.app.value, 'no banco: ' + fmtMoney(p.bank.value), openBtn(p.app.id, 'Corrigir')); })) +
    block('Está em outra fatura', r.elsewhere.map(function(p){ return line(p.app.shown, p.app.description, p.app.value, 'no app, na fatura de ' + Cards.invoiceLabel(p.app.key, card), openBtn(p.app.id)); }),
      'O banco cobrou nesta fatura e o app tem em outra: compra perto do fechamento ou parcelas adiantadas no banco. Abra para mudar a data, se quiser que bata.') +
    block('Só no app', r.onlyApp.map(function(a){ return line(a.shown, a.description, a.value, '', openBtn(a.id)); }), 'Não achei no arquivo: pode estar em outro cartão, em outra fatura ou repetido.') +
    block('Antecipado', r.advanced.map(function(x){ return line(x.bank.date, x.bank.description, x.bank.value, 'igual ao pagamento que você adiantou', ''); }), '', '', false) +
    block('Conferem', r.matched.map(function(p){ return line(p.app.shown, p.app.description, p.app.value, p.daysApart && p.bank.date !== p.app.shown ? 'no banco em ' + formatDateBr(p.bank.date) : '', ''); }), '', '', false) +
    block('Fora do período desta fatura', r.outside.map(function(b){ return line(b.date, b.description, b.value, '', ''); }), 'Estão no arquivo, mas são de outras datas: não entram na comparação.', '', false);
}
function manualHtml(card, key){
  var app = itemsOf(card, key), s = saved(), total = Cards.invoiceTotal(State.transactions, card, key), carry = Cards.carryTotal(card, key);
  // O banco mostra o total já sem o que foi antecipado: se o digitado bate com o que falta no app, é com ele que se compara.
  var advanced = Cards.invoiceAdvanced(card, key), net = money(total - advanced);
  var typed = s.total !== '' && s.total !== undefined, useNet = typed && advanced > 0 && Math.abs(Number(s.total) - total) > Math.abs(Number(s.total) - net);
  if (useNet) total = net;
  var e = typed ? explainDiff(s.total, total, app) : {diff: 0, suspects: [], repeated: []};
  var done = app.filter(function(a){ return s.ticks[a.id]; });
  return totalsHtml(typed ? fmtMoney(s.total) : 'falta digitar', total) +
    '<p class="rc-diff" aria-live="polite">' + (typed ? diffText(e.diff) : 'Digite acima o total que o banco mostra.') + '</p>' +
    (typed && e.diff > 0.004 ? '<button type="button" class="btn btn-primary btn-sm rc-wide" data-rc-diff="' + e.diff + '">Anotar o que falta</button>' : '') +
    (carry > 0 ? '<p class="field-hint">O total no app inclui ' + fmtMoney(carry) + ' de saldo de faturas anteriores.</p>' : '') +
    (advanced > 0 ? '<p class="field-hint">' + (useNet ? 'Comparando sem os ' + fmtMoney(advanced) + ' que você já adiantou.' : 'Você adiantou ' + fmtMoney(advanced) + ' nesta fatura: se o banco já desconta isso, o total no app fica ' + fmtMoney(net) + '.') + '</p>' : '') +
    (app.length ? '<p class="rc-progress">Marque o que você já achou no banco: <strong>' + done.length + ' de ' + app.length + '</strong> conferidos (' + fmtMoney(sumMoney(done, function(a){ return a.value; })) + ').</p>' +
      '<ul class="rc-list">' + app.map(function(a){
        var tag = e.suspects.indexOf(a.id) >= 0 ? '<em class="rc-tag">pode ser a sobra</em>' : e.repeated.indexOf(a.id) >= 0 ? '<em class="rc-tag">parece repetido</em>' : '';
        return '<li class="rc-row' + (s.ticks[a.id] ? ' done' : '') + '"><label class="rc-tick"><input type="checkbox" data-rc-tick="' + escapeHtml(a.id) + '"' + (s.ticks[a.id] ? ' checked' : '') + '>' +
          '<span class="rc-what"><span class="rc-desc">' + escapeHtml(a.description) + '</span><small>' + formatDateBr(a.shown) + (tag ? ' · ' + tag : '') + '</small></span>' +
          '<span class="rc-val tabular">' + fmtMoney(a.value) + '</span></label>' + openBtn(a.id) + '</li>';
      }).join('') + '</ul>' : '<p class="tx-meta">Nenhuma compra desta fatura no app ainda.</p>');
}

function toTx(card, key, b, n){
  var t = {type: 'expense', paymentMethod: 'cartao', cardId: card.id, amount: b.value, date: b.date, category: b.category, categoryLabel: catLabel(b.category, 'expense'),
    description: String(b.description || '').slice(0, 80), createdAt: Date.now() + (n || 0)};
  if (Cards.invoiceKeyFor(b.date, card) !== key) t.invoiceKey = key;   // o banco pôs nesta fatura: o app respeita
  return t;
}

export async function openReconcile(cardId, key){
  if (!session || session.cardId !== cardId || session.key !== key) session = {cardId: cardId, key: key, file: null};
  var card = findById(State.cards, cardId);
  if (!card) return;
  var s = saved();
  var r = await openModal({
    title: 'Conferir fatura · ' + card.name,
    submitLabel: null, cancelLabel: 'Fechar', wide: true,
    onSubmit: function(){ return {keepOpen: true}; },   // Enter no campo do total não fecha
    body: '<p class="field-hint">Fatura de ' + Cards.invoiceLabel(key, card) + ' · vence ' + formatDateBr(Cards.invoiceDates(key, card).due) + '</p>' +
      '<div id="rcManualHead"><div class="field"><label for="rcBank">Total da fatura no banco</label><span class="money-input"><span>R$</span><input id="rcBank" type="text" data-money autocomplete="off" inputmode="numeric" placeholder="0,00"></span></div></div>' +
      '<div class="field rc-file"><label for="rcFile">Ou deixe o app comparar: escolha a fatura do banco</label><input id="rcFile" type="file" accept=".ofx,.qfx,.csv,.txt,.pdf,text/csv,application/x-ofx,application/pdf">' +
        '<span class="field-hint">PDF, OFX ou CSV (o OFX e o CSV são mais precisos). O arquivo é lido só neste aparelho.</span></div>' +
      '<div class="field" id="rcPassField" hidden><label for="rcPass">Este PDF tem senha</label><div class="is-pass"><input id="rcPass" type="password" autocomplete="off" placeholder="Senha do PDF"><button type="button" class="btn btn-ghost btn-sm" id="rcPassBtn">Abrir</button></div></div>' +
      '<div id="rcBody" class="rc-body"></div>',
    onOpen: function(modal, close){
      var input = qs('#rcBank', modal), err = qs('[data-modal-error]', modal);
      if (s.total !== '' && s.total !== undefined) input.value = s.total;   // o campo de dinheiro formata sozinho
      function draw(){
        qs('#rcManualHead', modal).hidden = !!session.file;
        qs('.rc-file', modal).hidden = !!session.file;   // com o arquivo escolhido, “Tirar o arquivo” volta aqui
        qs('#rcBody', modal).innerHTML = session.file ? fileHtml(card, key) : manualHtml(card, key);
      }
      async function add(list){
        var txs = list.map(function(b, n){ return toTx(card, key, b, n); }).filter(function(t){ return !validateNewTransaction(t); });
        if (!txs.length){ toast('Não deu para adicionar: confira a data e o valor.'); return; }
        var added = await saveTransactions(txs);
        sortTransactions(); renderAll(); draw();
        toastAction(added.length === 1 ? 'Adicionado: ' + (added[0].description || fmtMoney(added[0].amount)) + '.' : added.length + ' lançamentos adicionados.', 'Desfazer', async function(){
          var ids = added.map(function(t){ return t.id; });
          await Store.removeMany(k(), 'transactions', ids);
          State.transactions = State.transactions.filter(function(t){ return ids.indexOf(t.id) < 0; });
          renderAll();
          if (modal.isConnected) draw();
          toast('Desfeito.');
        });
      }
      input.addEventListener('input', function(){ store({total: input.value.trim() === '' ? '' : money(input.value)}); draw(); });
      qs('#rcFile', modal).addEventListener('change', async function(){
        var f = this.files && this.files[0];
        if (!f) return;
        err.textContent = ''; qs('#rcBody', modal).innerHTML = '<p class="tx-meta">Lendo o arquivo…</p>';
        var out = await readFile(f, function(reason){
          return new Promise(function(resolve){
            var field = qs('#rcPassField', modal), pass = qs('#rcPass', modal);
            field.hidden = false; err.textContent = reason === 'wrong' ? 'Senha incorreta. Tente de novo.' : '';
            pass.value = ''; autoFocus(pass);
            qs('#rcPassBtn', modal).onclick = function(){ field.hidden = true; resolve(pass.value); };
          });
        });
        if (out.error){ err.textContent = out.error; session.file = null; } else session.file = out.file;
        this.value = '';
        draw();
      });
      modal.addEventListener('change', function(e){
        var id = e.target.getAttribute && e.target.getAttribute('data-rc-tick');
        if (!id) return;
        var ticks = Object.assign({}, saved().ticks);
        if (e.target.checked) ticks[id] = 1; else delete ticks[id];
        store({ticks: ticks}); draw();
      });
      modal.addEventListener('click', function(e){
        var b = e.target.closest('button');
        if (!b) return;
        if (b.hasAttribute('data-rc-open')) close({edit: b.getAttribute('data-rc-open')});
        else if (b.hasAttribute('data-rc-diff')) close({missing: Number(b.getAttribute('data-rc-diff'))});
        else if (b.hasAttribute('data-rc-clear')){ session.file = null; draw(); }
        else if (b.hasAttribute('data-rc-add')) add(session.result.onlyBank.filter(function(x){ return String(x.key) === b.getAttribute('data-rc-add'); }));
        else if (b.hasAttribute('data-rc-add-all')) add(session.result.onlyBank.filter(function(x){ return x.value > 0; }));
      });
      draw();
    }
  });
  // Abrir um lançamento fecha esta janela (uma por vez) e volta para a conferência depois.
  if (r && r.edit){ var t = findById(State.transactions, r.edit); if (t) await openTxModal(t); return openReconcile(cardId, key); }
  if (r && r.missing){ await openTxModal({type: 'expense', once: true, amount: r.missing, date: dateInside(card, key), pay: 'card:' + card.id}); return openReconcile(cardId, key); }
  session = null;
}
