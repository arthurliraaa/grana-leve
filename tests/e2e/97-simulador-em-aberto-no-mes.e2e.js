// Simulador: o mês atual traz tudo o que ainda está em aberto (parcela de dívida, conta fixa atrasada).
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);
  await L.patchDb(page, `
    u.accounts = [{id: 'a1', name: 'Nubank', initialBalance: 5000, baseDate: '2000-01-01', baseAt: 0, createdAt: 1}];
    u.debts = [{id: 'd1', name: 'Empréstimo', creditor: 'Banco', totalAmount: 1000, paidAmount: 0, monthlyPayment: 100, kind: 'pessoal', urgency: 'media', payments: [], createdAt: 1}];`);
  await L.reload(page);
  await L.tab(page, 'lancamentos'); await page.$eval('#segbtn-simular', e => e.click()); await L.sleep(300);
  await page.type('#simName', 'Teste'); await page.type('#simAmount', '10');
  await L.setVal(page, '#simPay', 'conta'); await L.sleep(400);
  const firstRow = async () => page.$eval('#simResult .sim-detail-table tbody tr', tr => [...tr.children].map(td => td.textContent.trim()));
  let row = await firstRow();
  L.ok(/R\$\s?100,00/.test(row[3]), 'a parcela da dívida ainda não paga pesa neste mês (' + row.join(' | ') + ')');
  L.ok(/R\$\s?100,00/.test(await page.$eval('#simResult .sim-table tbody tr', tr => tr.children[1].textContent)), 'e aparece no “Já assumido” do mês atual');

  await L.patchDb(page, `
    u.debts[0].paidAmount = 100;
    u.debts[0].payments = [{id: 'p1', date: arg.today, amount: 100, n: 1, accountId: null, asExpense: false, txId: null}];`, {today: L.monthKey(0) + '-01'});
  await L.reload(page);
  await L.tab(page, 'lancamentos'); await page.$eval('#segbtn-simular', e => e.click()); await L.sleep(300);
  await page.type('#simName', 'Teste'); await page.type('#simAmount', '10');
  await L.setVal(page, '#simPay', 'conta'); await L.sleep(400);
  row = await firstRow();
  L.ok(!/R\$\s?100,00/.test(row[3]) && /R\$\s?0,00|—/.test(row[3]), 'depois de pagar a parcela do mês, ela sai do em aberto (' + row.join(' | ') + ')');
  L.ok(/R\$\s?100,00/.test((await page.$$eval('#simResult .sim-detail-table tbody tr', rs => rs.map(r => r.children[3].textContent)))[1]), 'mas o mês seguinte continua com a parcela');

  L.section('Fatura deste mês com parte de outras pessoas, já paga em boa parte');
  await L.addCard(page, 'Inter', 5000, 28, 5);
  const card = (await L.db(page)).cards[0].id;
  await L.patchDb(page, `
    u.debts = [];
    u.receivables = [{id: 'rc1', person: 'Ana', kind: 'combinado', description: 'Compras no cartão', totalAmount: 900, receivedAmount: 0, urgency: 'media', createdAt: 1}];
    u.transactions.push({id: 'm1', type: 'expense', category: 'lazer', amount: 120, date: '2026-10-10', description: 'Minha compra', paymentMethod: 'cartao', cardId: arg.card, createdAt: 10});
    u.transactions.push({id: 'o1', type: 'expense', category: 'lazer', amount: 900, date: '2026-10-11', description: 'Compra da Ana', paymentMethod: 'cartao', cardId: arg.card, forOther: {receivableId: 'rc1', amount: 900}, createdAt: 11});
    u.cards[0].invoicePayments = {'2026-10': {amount: 900, date: '2026-11-02', accountId: 'a1'}};`, {card});
  await L.reload(page); await L.tab(page, 'dashboard'); await L.sleep(600);
  if (await L.modalOpen(page)) await L.closeModal(page);
  const card1 = await L.text(page, '#summaryCards .sum-card:nth-child(2)');
  const falta = Number((card1.match(/dos quais R\$\s*([\d.]+,\d{2}) são seus/) || [])[1].replace('.', '').replace(',', '.'));
  await L.tab(page, 'lancamentos'); await page.$eval('#segbtn-simular', e => e.click()); await L.sleep(300);
  await page.type('#simName', 'Teste'); await page.type('#simAmount', '10');
  await L.setVal(page, '#simPay', 'conta'); await L.sleep(400);
  const money = t => Number((t.match(/([\d.]+,\d{2})/) || [])[1].replace('.', '').replace(',', '.'));
  const inv = money((await firstRow())[1]);
  L.ok(Math.abs(inv - falta) < 0.005, 'o que falta pagar este mês no simulador (' + inv + ') bate com “dos quais são seus” do Início (' + falta + ')');

  L.section('Início: quem ainda vai devolver');
  await L.tab(page, 'dashboard'); await L.sleep(400);
  L.ok(!!(await page.$('#monthStatus button[data-explain="devolver"]')), '“se te devolverem” no resumo é um botão');
  await page.$eval('#monthStatus button[data-explain="devolver"]', e => e.click()); await L.sleep(400);
  const who = await L.text(page, '#modalRoot');
  L.ok(/Quem ainda vai te devolver/.test(who) && /Ana\s*R\$\s?900,00/.test(who), 'abre a lista de quem deve devolver: Ana, R$ 900,00 (' + who.slice(0, 120) + ')');
  await L.closeModal(page);
  L.ok(await page.$eval('#monthStatus button[data-explain="devolver"]', e => getComputedStyle(e).textDecorationLine === 'underline'), 'o “se te devolverem” é sublinhado, para parecer clicável');

  L.section('Parcelas já marcadas como devolvidas pelas faturas não contam como “a devolver”');
  await L.patchDb(page, `u.receivables[0].payments = [{id: 'pf', date: arg.d, amount: 900, accountId: null, asIncome: false, txId: null, fromInvoices: true}]; u.receivables[0].receivedAmount = 900;`, {d: L.monthKey(0) + '-05'});
  await L.reload(page); await L.tab(page, 'dashboard'); await L.sleep(600);
  if (await L.modalOpen(page)) await L.closeModal(page);
  L.ok(!(await page.$('#monthStatus button[data-explain="devolver"]')) && !/Ana/.test(await L.text(page, '#monthStatus')), 'sem nada a devolver, o resumo não mostra “se te devolverem”');
});
