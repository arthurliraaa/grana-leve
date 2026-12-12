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
});
