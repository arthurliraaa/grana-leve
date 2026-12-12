// PDFs das faturas e relatório do mês trazem as contas fixas (jsPDF do CDN: pula sem internet).
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);
  await L.addCard(page, 'Inter', 3000, 28, 5);
  const card = (await L.db(page)).cards[0].id;
  await L.patchDb(page, `
    u.accounts = [{id: 'a1', name: 'Nubank', initialBalance: 3000, baseDate: '2000-01-01', baseAt: 0, createdAt: 1}];
    u.transactions.push({id: 'c1', type: 'expense', category: 'lazer', amount: 200, date: arg.d, description: 'Cinema', paymentMethod: 'cartao', cardId: arg.card, createdAt: 5});
    u.bills = [
      {id: 'b1', name: 'Internet', category: 'moradia', amount: 100, every: 1, dueDay: 28, startMonth: arg.m, pay: 'acc:a1', amounts: [], paid: {}, createdAt: Date.now()},
      {id: 'b2', name: 'Streaming', category: 'lazer', amount: 40, every: 1, dueDay: 20, startMonth: arg.m, pay: 'card:' + arg.card, amounts: [], paid: {}, createdAt: Date.now()}];`,
    {card, d: L.monthKey(0) + '-10', m: L.monthKey(0)});
  await L.reload(page); await L.tab(page, 'cartoes'); await L.sleep(500);

  // Pede um PDF para carregar o jsPDF; depois passa a anotar os textos que ele escreve.
  await page.$eval('#walletSummary [data-allinv-pdf="0"]', e => e.click());
  const ok = await page.waitForFunction(() => window.jspdf && window.jspdf.jsPDF, {timeout: 15000}).then(() => true).catch(() => false);
  if (!ok){ console.log('Pulado: sem internet para baixar o jsPDF do CDN.'); return; }
  await L.sleep(800); await L.closeModal(page);
  await page.evaluate(() => {
    window.__pdfText = [];
    const Real = window.jspdf.jsPDF;
    window.jspdf.jsPDF = function(){
      const doc = new Real(...arguments), orig = doc.text.bind(doc);
      doc.text = function(t){ window.__pdfText.push(Array.isArray(t) ? t.join(' ') : String(t)); return orig(...arguments); };
      return doc;
    };
    window.jspdf.jsPDF.version = Real.version;
  });
  const texts = async () => (await page.evaluate(() => window.__pdfText)).join(' | ');
  const reset = () => page.evaluate(() => { window.__pdfText = []; });

  L.section('PDF de todas as faturas');
  await reset();
  await page.$eval('#walletSummary [data-allinv-pdf="1"]', e => e.click()); await L.sleep(1200);   // a compra de novembro vence em dezembro
  let t = await texts();
  L.ok(/Contas fixas deste mês/.test(t) && /Internet/.test(t) && /Streaming/.test(t), 'lista as contas fixas ainda não pagas (' + t.slice(0, 80) + '…)');
  L.ok(/Cartão Inter/.test(t) && /Conta Nubank/.test(t), 'diz com o que cada uma é paga');
  L.ok(/Sobra depois das contas fixas/.test(t) && /Contas fixas ainda a pagar/.test(t), 'a sobra considera as contas fixas');
  await L.closeModal(page);

  L.section('PDF de uma fatura');
  await reset();
  await L.menuAction(page, '[data-inv-pdf]'); await L.sleep(1200);
  t = await texts();
  L.ok(/Fatura Inter/.test(t), 'gerou a fatura do cartão (' + t.slice(0, 60) + ')');
  L.ok(/Contas fixas previstas nesta fatura/.test(t) && /Streaming/.test(t) && !/Internet/.test(t), 'a fatura do cartão mostra as contas fixas previstas nela (só a do cartão)');
  await L.closeModal(page);
});
