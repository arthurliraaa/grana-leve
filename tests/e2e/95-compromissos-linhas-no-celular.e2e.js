// Compromissos no celular: cada valor é uma linha compacta que abre o cartão; no computador o cartão fica inteiro.
import * as L from './lib.js';

L.run(async ({page}) => {
  const phone = {width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2};
  await page.setViewport(phone);
  await L.signup(page);
  await page.setViewport(phone);
  const m = L.monthKey(0);
  await L.patchDb(page, `
    u.receivables = [
      {id: 'r1', person: 'Gessi Lira', kind: 'cartao', description: 'Sofá', totalAmount: 1800, receivedAmount: 0, installments: 6, installmentAmount: 300, dueDate: arg.m + '-05', urgency: 'media', createdAt: 1},
      {id: 'r2', person: 'Gessi Lira', kind: 'emprestimo', description: 'Conserto do carro', totalAmount: 500, receivedAmount: 100, dueDate: arg.m + '-28', urgency: 'media', createdAt: 2},
      {id: 'r3', person: 'Gessi Lira', kind: 'combinado', description: 'Jantar', totalAmount: 300, receivedAmount: 0, dueDate: arg.m + '-29', urgency: 'media', createdAt: 3},
      {id: 'r4', person: 'Maria Souza', kind: 'combinado', description: 'Show', totalAmount: 250, receivedAmount: 50, dueDate: arg.m + '-18', urgency: 'media', createdAt: 4}];
    u.debts = [
      {id: 'd1', name: 'Notebook', creditor: 'Loja Beta', totalAmount: 3600, paidAmount: 1200, monthlyPayment: 300, kind: 'pessoal', urgency: 'media', createdAt: 1},
      {id: 'd2', name: 'Celular', creditor: 'Loja Beta', totalAmount: 2400, paidAmount: 800, monthlyPayment: 200, kind: 'pessoal', urgency: 'media', createdAt: 2}];
  `, {m});
  await L.tab(page, 'receber'); await L.sleep(500);
  const card = id => page.evaluate(id => { const e = document.querySelector('[data-dc-toggle="' + id + '"]').closest('.debt-card'), r = e.getBoundingClientRect();
    return {h: Math.round(r.height), open: e.classList.contains('dc-open'), late: e.classList.contains('dc-late'), body: getComputedStyle(e.querySelector('.card-actions')).display, text: e.querySelector('.dc-sum').innerText.replace(/\s+/g, ' ')}; }, id);

  L.section('Me devem: linhas compactas');
  let r1 = await card('rr1');
  L.ok(r1.h < 100 && !r1.open && r1.body === 'none', 'fechado, o valor ocupa uma linha (' + r1.h + ' px) e os botões ficam escondidos');
  L.ok(/Sofá/.test(r1.text) && /Parcela 1 de 6/.test(r1.text) && /atrasado/.test(r1.text) && /R\$\s?1\.800,00/.test(r1.text) && r1.late, 'a linha traz o nome, a parcela, o atraso e quanto falta; o atrasado ganha destaque');
  const list = await page.$eval('#recvGrid', e => Math.round(e.getBoundingClientRect().height));
  L.ok(list < 844 * 1.2, 'a lista inteira cabe em ~1 tela e pouco (' + list + ' px; antes ~3 telas)');
  await page.$eval('[data-dc-toggle="rr1"]', e => e.click()); await L.sleep(250);
  r1 = await card('rr1');
  L.ok(r1.open && r1.body !== 'none' && r1.h > 200 && await page.$eval('[data-dc-toggle="rr1"]', e => e.getAttribute('aria-expanded') === 'true'), 'tocar abre o cartão completo, com os botões');
  L.ok(!!(await page.$('[data-dc-toggle="rr1"]').then(h => h.evaluate(e => e.closest('.debt-card').querySelector('[data-recv-get]')))), 'e o “Registrar recebimento” está lá');
  await L.tab(page, 'dashboard'); await L.sleep(300); await L.tab(page, 'receber'); await L.sleep(400);
  L.ok((await card('rr1')).open && !(await card('rr2')).open, 'o que foi aberto continua aberto ao voltar; os outros seguem fechados');
  await page.$eval('[data-dc-toggle="rr1"]', e => e.click()); await L.sleep(200);
  L.ok(!(await card('rr1')).open, 'tocar de novo fecha');
  L.ok((await page.$$('[data-recv-get-all], [data-recv-charge-all]')).length >= 2, '“Registrar tudo” e “Cobrar tudo” do grupo continuam à vista');

  L.section('Eu devo: o mesmo');
  await L.tab(page, 'dividas'); await L.sleep(500);
  const d1 = await card('dd1');
  L.ok(d1.h < 100 && /Notebook/.test(d1.text) && /Parcela\s*R\$\s?300,00/.test(d1.text) && /R\$\s?2\.400,00/.test(d1.text), 'dívida: uma linha com a parcela e quanto falta (' + d1.h + ' px)');
  await page.$eval('[data-dc-toggle="dd1"]', e => e.click()); await L.sleep(250);
  L.ok(!!(await page.evaluate(() => document.querySelector('[data-dc-toggle="dd1"]').closest('.debt-card').querySelector('[data-debt-pay]'))) && (await card('dd1')).open, 'tocar abre, com “Registrar pagamento”');
  L.ok(await L.noHorizontalScroll(page), 'sem rolagem lateral');

  L.section('No computador: cartão inteiro, sem a linha');
  await page.setViewport({width: 1200, height: 900}); await L.sleep(300);
  const pc = await page.evaluate(() => { const e = document.querySelector('[data-dc-toggle="dd1"]'); return {sum: getComputedStyle(e).display, body: getComputedStyle(e.closest('.debt-card').querySelector('.card-actions')).display}; });
  L.ok(pc.sum === 'none' && pc.body !== 'none', 'a linha não aparece e o cartão fica completo');
});
