// Pagar uma parte da fatura que tem gasto de outras pessoas: o popup diz quanto é seu, pergunta de quem é o dinheiro e,
// depois de pagar, “seu” diminui no cartão, no Início e nas frases.
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);
  await L.addCard(page, 'Inter', 9000, 28, 5);
  const card = (await L.db(page)).cards[0];
  await L.patchDb(page, `
    u.accounts = [{id: 'a1', name: 'Inter', initialBalance: 5000, baseDate: '2000-01-01', baseAt: 0, createdAt: 1}];
    const t = (id, o) => u.transactions.push(Object.assign({id, type: 'expense', category: 'lazer', date: arg.old, description: id, createdAt: 1, paymentMethod: 'cartao', cardId: arg.card}, o));
    u.receivables = [{id: 'r1', person: 'Gessi', kind: 'cartao', totalAmount: 1813.40, receivedAmount: 0, linked: true, createdAt: 1}];
    t('meu', {amount: 1233.58});
    t('dela', {amount: 1813.40, forOther: {person: 'Gessi', receivableId: 'r1'}});
  `, {old: L.monthKey(-1) + '-10', card: card.id});
  const key = await page.evaluate(async (c, d) => { const {invoiceKeyFor} = await import('/js/domain/cards.js'); return invoiceKeyFor(d, c); }, card, L.monthKey(-1) + '-10');
  const shown = async () => page.$eval('#bankList .cc-invoice .inv-nav span:nth-child(2)', e => e.textContent);
  await L.tab(page, 'cartoes'); await L.sleep(300);
  const label = await page.evaluate(async (c, k) => { const {invoiceLabel} = await import('/js/domain/cards.js'); return invoiceLabel(k, c); }, card, key);
  for (let i = 0; i < 4 && !(await shown()).includes(label); i++){ await page.$eval('[data-inv-shift][data-dir="-1"]', e => e.click()); await L.sleep(200); }
  L.section('No cartão e no popup de pagamento');
  L.ok(/Do que falta, seu:\s*R\$\s?1\.233,58/.test(await L.text(page, '#bankList .cc-invoice')), 'o cartão diz quanto do que falta é seu');
  await page.$eval('[data-inv-paid]', e => e.click()); await L.sleep(300);
  L.ok(/Do que falta, R\$\s?1\.233,58 é seu/.test(await L.text(page, '#modalRoot')), 'o popup de pagar também');
  L.ok(await page.$eval('.pay-covers', e => e.hidden), 'pagando a fatura toda não há o que perguntar');
  await page.$eval('input[name=mode][value=adiantado]', e => e.click()); await L.sleep(150);
  L.ok(!(await page.$eval('.pay-covers', e => e.hidden)) && await page.$eval('input[name=covers][value=mine]', e => e.checked), 'pagando uma parte, pergunta de quem é o dinheiro (começa em “meu”)');
  await L.setVal(page, '#ipPaid', '1233,58');
  await L.submitModal(page); await L.sleep(300);
  let d = await L.db(page);
  L.ok(!d.cards[0].invoiceAdvances[key][0].covers, 'o padrão fica gravado sem marca');
  L.ok(/Do que falta, seu:\s*R\$\s?0,00/.test(await L.text(page, '#bankList .cc-invoice')) && /1\.813,40/.test(await L.text(page, '#bankList .cc-invoice .cc-left')), 'falta 1.813,40 e nada é seu');
  await L.tab(page, 'dashboard'); await L.sleep(300);
  const card2 = await L.text(page, '#summaryCards .sum-card:nth-child(2)');
  L.ok(/Falta pagar R\$\s?1\.813,40 neste mês, dos quais R\$\s?0,00 são seus/.test(card2), 'o Início se atualiza: nada do que falta é seu');
  const st = await L.text(page, '#monthStatus');
  L.ok(/sobram R\$\s?1\.953,02, ou R\$\s?3\.766,42 se te devolverem/.test(st), 'saldo: 5.000 − 1.233,58 − 1.813,40; com a devolução, 5.000 − 1.233,58');

  L.section('Dinheiro que as outras pessoas passaram');
  await L.patchDb(page, `u.cards[0].invoiceAdvances = {}; u.receivables[0].receivedAmount = 1000;`);
  await L.tab(page, 'cartoes'); await L.sleep(300);
  for (let i = 0; i < 4 && !(await shown()).includes(label); i++){ await page.$eval('[data-inv-shift][data-dir="-1"]', e => e.click()); await L.sleep(200); }
  await page.$eval('[data-inv-paid]', e => e.click()); await L.sleep(300);
  await page.$eval('input[name=mode][value=adiantado]', e => e.click()); await L.sleep(100);
  await page.$eval('input[name=covers][value=others]', e => e.click());
  await L.setVal(page, '#ipPaid', '1000');
  await page.setViewport({width: 390, height: 800}); await L.sleep(300);
  await page.screenshot({path: '/tmp/claude-1000/s/453127531839/scratchpad/pagar-celular.png'}).catch(() => {});
  L.ok(await L.noHorizontalScroll(page), 'o popup cabe no celular');
  await L.submitModal(page); await L.sleep(300);
  d = await L.db(page);
  L.ok(d.cards[0].invoiceAdvances[key][0].covers === 'others', 'fica gravado que o dinheiro era de outras pessoas');
  L.ok(/Do que falta, seu:\s*R\$\s?1\.233,58/.test(await L.text(page, '#bankList .cc-invoice')), 'a sua parte continua faltando');
});
