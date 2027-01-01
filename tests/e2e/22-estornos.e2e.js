// Estornos: Pix volta para a conta, cartão com fatura aberta/fechada e compra parcelada.
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);
  await L.tab(page, 'cartoes');
  await page.type('#accName', 'Nubank'); await page.type('#accBalance', '1000');
  await page.click('#accountForm button[type=submit]'); await L.sleep(250);
  await L.addCard(page, 'Inter', 3000, 1, 8);
  let d = await L.db(page);
  const acc = d.accounts[0], card = d.cards[0];
  const tile = async label => L.moneyOf(await page.evaluate(l => [...document.querySelectorAll('#statTiles .tile')].find(x => x.querySelector('.tile-lbl').textContent === l).querySelector('.tile-val').textContent, label));
  // Abre a edição do lançamento, indo ao mês dele na lista do Extrato.
  const openEdit = async id => {
    await L.tab(page, 'lancamentos');
    const sel = '#txList [data-edit-tx="' + id + '"]';
    while (!(await page.$(sel)) && await page.$eval('#nextMonth', el => !el.disabled)){ await page.click('#nextMonth'); await L.sleep(60); }
    for (let i = 0; i < 24 && !(await page.$(sel)); i++){ await page.click('#prevMonth'); await L.sleep(60); }
    await L.openNotes(page);
    await page.click(sel); await L.sleep(200);
  };

  L.section('Pix: o valor volta para a conta');
  await L.addTx(page, {amount: 80, pay: 'acc:' + acc.id, desc: 'Tênis', category: 'compras'});
  d = await L.db(page);
  const pix = d.transactions[0];
  await openEdit(pix.id);
  await page.click('#modalRoot [data-m-reversal]'); await L.sleep(250);
  L.ok(await L.modalTitle(page) === 'Registrar estorno' && await page.$eval('#rvAmount', el => el.value) === '80', 'abre o estorno com o valor da compra');
  L.ok(await page.$('#rvInv') === null && /volta para o saldo de Nubank/.test(await L.text(page, '#modalRoot')), 'sem cartão: explica que volta para a conta');
  await L.setVal(page, '#rvAmount', '100');
  await L.submitModal(page); await L.sleep(150);
  L.ok(/não pode passar de R\$\s?80,00/.test(await L.modalError(page)), 'não estorna mais que a compra');
  await L.setVal(page, '#rvAmount', '30');
  await L.submitModal(page); await L.sleep(300);
  d = await L.db(page);
  const rv = d.transactions.find(t => t.reversal);
  L.ok(rv.amount === -30 && rv.reversal.of === pix.id && rv.accountId === acc.id, 'estorno parcial de 30 ligado à compra');
  L.ok(d.transactions.some(t => t.id === pix.id && t.amount === 80), 'compra original continua no histórico');
  const txt = await L.text(page, '#txList');
  L.ok(/Estornado: R\$\s?30,00/.test(txt) && /Estorno de Tênis/.test(txt) && /\+ R\$\s?30,00/.test(txt), 'lista: compra “estornada”, estorno como crédito (+)');
  await L.tab(page, 'cartoes');
  L.ok(L.moneyOf(await L.text(page, '#bankList .account-balance')) === 950, 'saldo: 1000 − 80 + 30 = 950');
  await L.tab(page, 'dashboard');
  L.ok(await tile('Gastos do mês') === 50, 'gastos do mês: 80 − 30 = 50');
  await openEdit(rv.id);
  L.ok(!(await L.modalOpen(page)) && /Estornos não são editados/.test(await L.allToasts(page)), 'estorno não é editado (exclui e registra de novo)');

  L.section('Cartão: fatura já fechada → crédito na próxima, ou escolher a da compra');
  const old = L.dayOffset(-40);
  await L.addTx(page, {amount: 200, pay: 'card:' + card.id, desc: 'Mochila', category: 'compras', date: old});
  d = await L.db(page);
  const moch = d.transactions.find(t => t.description === 'Mochila');
  await openEdit(moch.id);
  await page.click('#modalRoot [data-m-reversal]'); await L.sleep(250);
  const opts = await page.$$eval('#rvInv option', o => o.map(x => [x.value, x.textContent]));
  const def = await page.$eval('#rvInv', el => el.value);
  L.ok(opts.length >= 2 && /fechada|vencida/.test(opts[0][1]) && def !== opts[0][0], 'lista as faturas desde a da compra; padrão: a aberta');
  await L.submitModal(page); await L.sleep(300);
  d = await L.db(page);
  const rv2 = d.transactions.find(t => t.reversal && t.reversal.of === moch.id);
  L.ok(rv2.invoiceKey === def && rv2.cardId === card.id && rv2.amount === -200, 'crédito de 200 na fatura aberta');
  await L.tab(page, 'cartoes');

  L.section('Parcelada: estornar também as parcelas futuras');
  await L.addTx(page, {amount: 300, pay: 'card:' + card.id, install: 3, desc: 'Fone', category: 'compras'});
  d = await L.db(page);
  const fone = d.transactions.filter(t => t.installment && t.installment.baseDescription === 'Fone').sort((a, b) => a.installment.n - b.installment.n);
  await openEdit(fone[0].id);
  await page.click('#modalRoot [data-m-reversal]'); await L.sleep(250);
  L.ok(/Parcelas já cobradas: 1 \(R\$\s?100,00\) · futuras: 2 \(R\$\s?200,00\)/.test(await L.text(page, '#modalRoot')), 'mostra parcelas cobradas e futuras');
  await L.submitModal(page); await L.sleep(400);
  d = await L.db(page);
  const revs = d.transactions.filter(t => t.reversal && fone.some(f => f.id === t.reversal.of));
  L.ok(revs.length === 3 && revs.every(r => r.amount === -100), 'três créditos de 100 (a cobrada e as duas futuras)');
  L.ok(fone.slice(1).every(f => revs.some(r => r.reversal.of === f.id && r.date === f.date)), 'cada parcela futura é estornada na própria data (mesma fatura)');
  await openEdit(fone[0].id);
  await page.click('#modalRoot [data-m-reversal]'); await L.sleep(250);
  L.ok(/já foi estornada por completo/.test(await L.allToasts(page)), 'não deixa estornar de novo o que já foi estornado');
  await L.tab(page, 'cartoes');
  L.ok(/R\$\s?3\.000,00/.test(await L.text(page, '#bankList .credit-card .avail')), 'limite do cartão volta ao total');

  L.section('Parcelada: o banco devolve a compra toda numa fatura e continua cobrando as parcelas');
  await L.addTx(page, {amount: 300, pay: 'card:' + card.id, install: 3, desc: 'Câmera', category: 'compras'});
  d = await L.db(page);
  const cam = d.transactions.filter(t => t.installment && t.installment.baseDescription === 'Câmera').sort((a, b) => a.installment.n - b.installment.n);
  const invoiceNumbers = (data, ids) => page.evaluate(async (data, ids) => {
    const C = await import('/js/domain/cards.js'), card = data.cards[0];
    return ids.map(id => { const t = data.transactions.find(x => x.id === id), key = C.txInvoiceKey(t, card); return {key, total: C.invoiceTotal(data.transactions, card, key), left: C.invoiceLeft(data.transactions, card, key)}; });
  }, data, ids);
  const before = await invoiceNumbers(d, cam.map(c => c.id));
  await openEdit(cam[0].id);
  await page.click('#modalRoot [data-m-reversal]'); await L.sleep(250);
  L.ok(!!(await page.$('#modalRoot input[name=how][value=once]')) && await page.$eval('input[name=how][value=each]', e => e.checked), 'a compra parcelada oferece “parcela por parcela” (padrão) e “a compra toda de uma vez”');
  L.ok(await page.$eval('#rvAmount', e => e.value) === '100', 'por padrão, só o que já foi cobrado (100)');
  await page.$eval('input[name=how][value=once]', e => e.click()); await L.sleep(250);
  L.ok(await page.$eval('#rvAmount', e => e.value) === '300' && !(await page.$eval('.rv-once-hint', e => e.hidden)) && await page.$eval('#rvFutureRow', e => e.hidden), 'de uma vez: o valor vira a compra toda (300), aparece a explicação e some “estornar as futuras”');
  await L.submitModal(page); await L.sleep(500);
  d = await L.db(page);
  const camRevs = d.transactions.filter(t => t.reversal && cam.some(c => c.id === t.reversal.of));
  L.ok(camRevs.length === 1 && camRevs[0].amount === -300 && camRevs[0].reversal.whole === true, 'um único crédito de 300, marcado como da compra toda');
  L.ok(cam.slice(1).every(c => !d.transactions.some(t => t.reversal && t.reversal.of === c.id)), 'as parcelas futuras continuam como estavam (não foram estornadas)');
  const after = await invoiceNumbers(d, cam.map(c => c.id));
  L.ok(after[0].total < before[0].total, 'a fatura que recebeu o crédito baixou (o crédito passa do valor dela)');
  L.ok(after.every(x => x.left === 0), 'o que sobra do crédito abate as faturas seguintes: nenhuma das três tem o que pagar, e as parcelas continuam nelas');
  await L.tab(page, 'lancamentos'); await L.sleep(300);
  await page.$eval('#nextMonth', e => e.click()); await L.sleep(400);
  const txtL = await L.text(page, '#txList');
  L.ok(/Estornado: R\$\s?300,00 · compra toda numa fatura só/.test(txtL) && /Estorno da compra toda: Câmera/.test(txtL), 'a lista mostra “Estornado … compra toda numa fatura só” e o crédito');
  await openEdit(cam[0].id);
  await page.click('#modalRoot [data-m-reversal]'); await L.sleep(250);
  L.ok(/já foi estornada por completo/.test(await L.allToasts(page)), 'não deixa estornar de novo');

  L.section('Estorno parcial: devolveram só uma parte (10 de uma compra de 100)');
  await L.addTx(page, {amount: 100, pay: 'card:' + card.id, desc: 'Dois itens', category: 'compras'});
  d = await L.db(page);
  const dois = d.transactions.find(t => t.description === 'Dois itens' && !t.reversal);
  const reverse = async (valor) => { await openEdit(dois.id); await page.click('#modalRoot [data-m-reversal]'); await L.sleep(250); if (valor !== undefined) await L.setVal(page, '#rvAmount', valor); };
  await reverse('10'); await L.submitModal(page); await L.sleep(400);
  d = await L.db(page);
  L.ok(d.transactions.filter(t => t.reversal && t.reversal.of === dois.id).map(t => t.amount).join() === '-10', 'estorno de 10 numa compra de 100: um crédito de 10');
  await reverse();
  L.ok(await page.$eval('#rvAmount', e => e.value) === '90', 'ao estornar de novo, o valor sugerido é o que sobrou (90)');
  await L.setVal(page, '#rvAmount', '20'); await L.submitModal(page); await L.sleep(400);
  await reverse('80'); await L.submitModal(page); await L.sleep(300);
  L.ok(/não pode passar de R\$\s?70,00/.test(await L.modalError(page)), 'depois de 10 + 20 já estornados, pedir 80 é recusado: só dá para devolver mais 70');
  await L.setVal(page, '#rvAmount', '70'); await L.submitModal(page); await L.sleep(400);
  d = await L.db(page);
  L.ok(d.transactions.filter(t => t.reversal && t.reversal.of === dois.id).reduce((a, t) => a + t.amount, 0) === -100, 'somando as três devoluções (10, 20 e 70) a compra fica estornada por completo');
  await openEdit(dois.id); await page.click('#modalRoot [data-m-reversal]'); await L.sleep(250);
  L.ok(/já foi estornada por completo/.test(await L.allToasts(page)), 'e não deixa estornar além do valor da compra');

  L.section('Parcelada: devolução parcial de 10, depois o resto');
  await L.addTx(page, {amount: 300, pay: 'card:' + card.id, install: 3, desc: 'Lente', category: 'compras'});
  d = await L.db(page);
  const lente = d.transactions.filter(t => t.installment && t.installment.baseDescription === 'Lente').sort((a, b) => a.installment.n - b.installment.n);
  await openEdit(lente[0].id); await page.click('#modalRoot [data-m-reversal]'); await L.sleep(250);
  await page.$eval('input[name=how][value=once]', e => e.click()); await L.sleep(200);
  await L.setVal(page, '#rvAmount', '10'); await L.submitModal(page); await L.sleep(400);
  d = await L.db(page);
  L.ok(d.transactions.filter(t => t.reversal && lente.some(x => x.id === t.reversal.of)).map(t => t.amount).join() === '-10', 'devolução de 10 numa compra de 300 em 3x: um crédito de 10, parcelas intactas');
  await openEdit(lente[0].id); await page.click('#modalRoot [data-m-reversal]'); await L.sleep(250);
  L.ok(!(await page.$('input[name=how][value=each]')) && await page.$eval('#rvAmount', e => e.value) === '290', 'depois, só “a compra toda de uma vez” (sem parcela por parcela), com o que sobrou (290)');
  await L.setVal(page, '#rvAmount', '300'); await L.submitModal(page); await L.sleep(300);
  L.ok(/não pode passar de R\$\s?290,00/.test(await L.modalError(page)), 'e não deixa passar de 290');
  await L.closeModal(page);
});

