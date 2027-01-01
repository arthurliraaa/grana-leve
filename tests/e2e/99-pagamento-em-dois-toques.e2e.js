// Forma de pagamento em dois toques (o jeito e o banco), o “+” do resumo sem redesenhar a tela e a animação de abrir PDF.
import * as L from './lib.js';

L.run(async ({page}) => {
  await page.goto(L.BASE, {waitUntil: 'domcontentloaded'});
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('granaleve_backend', 'local'); });
  await page.goto(L.BASE, {waitUntil: 'domcontentloaded'});
  await L.signup(page);
  await L.addCard(page, 'Nubank', '5000', '3', '10');
  await L.addCard(page, 'Inter', '3000', '5', '12');

  L.section('Escolher a forma de pagamento');
  await page.setViewport({width: 375, height: 800});
  await page.evaluate(() => document.querySelector('#fabAdd').click()); await L.sleep(300);
  const chosen = () => page.$eval('#mPay', e => e.selectedOptions[0].textContent);
  await page.click('#mPayField [data-pay-kind="card"]');
  L.ok(/Nubank/.test(await chosen()), 'tocar em “Crédito” já escolhe um cartão');
  L.ok(!(await page.$eval('#mInstallField', e => e.hidden)), 'e mostra as parcelas');
  await page.click('#mPayField .pay-banks button:nth-child(2)');
  L.ok(/Inter/.test(await chosen()), 'o segundo toque troca o cartão');
  await page.click('#mPayField [data-pay-kind="conta"]');
  L.ok(await page.$eval('#mPay', e => e.value) === 'conta' && await page.$eval('#mInstallField', e => e.hidden), 'dinheiro não tem parcelas');
  await page.click('#mPayField [data-pay-kind="card"]');
  L.ok(/Inter/.test(await chosen()), 'voltar para “Crédito” lembra o cartão usado');
  L.ok(await L.noHorizontalScroll(page), 'cabe no celular');
  await L.setVal(page, '#mAmount', 40); await L.submitModal(page);
  L.ok((await L.db(page)).transactions.some(t => t.amount === 40 && t.paymentMethod === 'cartao'), 'o gasto é salvo no cartão');
  await page.setViewport({width: 1280, height: 900});
  for (const n of ['MercadoPago', 'Itaú', 'C6']) await L.addCard(page, n, '1000', '3', '10');
  await page.click('#fabAdd'); await L.sleep(300);
  await page.click('#mPayField [data-pay-kind="card"]');
  const list = await page.$$eval('#mPayField [data-pay-list] option', os => os.map(o => o.textContent));
  L.ok(list.length === 5 && list.includes('Itaú') && !(await page.$('#mPayField .pay-banks')), 'com 5 cartões, vira uma lista curta só com os nomes');
  const itau = await page.$eval('#mPayField [data-pay-list]', e => [...e.options].find(o => o.textContent === 'Itaú').value);
  await page.select('#mPayField [data-pay-list]', itau);
  L.ok(/Itaú/.test(await chosen()), 'e escolher na lista vale para o gasto');
  await L.closeModal(page);

  L.section('A mesma escolha em Simular e Contas fixas');
  const go = async h => { await page.evaluate(x => { location.hash = x; }, h); await L.sleep(400); };
  const pick = (sel, kind) => page.$eval(sel, (e, k) => { const b = e.closest('.field').querySelector('[data-pay-kind="' + k + '"]'); if (b) b.click(); return b ? e.value : null; }, kind);
  await page.evaluate(() => { const k = 'granaleve_local_db_v1', o = JSON.parse(localStorage.getItem(k));
    for (const u of Object.values(o.users)) u.goals = [{id: 'gv', name: 'Viagem', currentAmount: 300, targetAmount: 1000, createdAt: 1}];
    localStorage.setItem(k, JSON.stringify(o)); });
  await L.reload(page); await go('#/lancamentos/simular');
  L.ok(await pick('#simPay', 'conta') === 'conta' && await page.$eval('[data-card]', e => e.hidden), 'simular: dinheiro esconde as parcelas');
  L.ok(/^card:/.test(await pick('#simPay', 'card')) && !(await page.$eval('[data-card]', e => e.hidden)), 'simular: crédito mostra as parcelas');
  L.ok(await pick('#simPay', 'goal') === 'goal:gv' && !(await page.$eval('[data-goalbox]', e => e.hidden)), 'simular: dá para usar o dinheiro de uma meta');
  L.ok(await pick('#simPay2', 'goal') === null && await pick('#simPay2', 'conta') === 'conta', 'simular: a segunda forma não oferece meta');
  L.ok(/^card:/.test(await pick('#simFixPay', 'card')), 'simular: gasto fixo também');
  await go('#/lancamentos/contas-fixas');
  L.ok(/^card:/.test(await pick('#billPay', 'card')), 'conta fixa: escolhe o crédito');
  await L.setVal(page, '#billName', 'Internet'); await L.setVal(page, '#billAmount', 99); await L.setVal(page, '#billDay', 20);
  await page.$eval('#billForm', f => f.requestSubmit()); await L.sleep(500);
  const bill = async () => (await L.db(page)).bills.find(b => b.name === 'Internet');
  L.ok(/^card:/.test(((await bill()) || {}).pay), 'conta fixa: salva no cartão escolhido');
  await page.$eval('[data-bill-edit]', b => b.click()); await L.sleep(400);
  L.ok(await page.$eval('#bePay', e => e.closest('.field').querySelector('[data-pay-kind="card"]').getAttribute('aria-pressed') === 'true' || !!e.closest('.field').querySelector('[data-pay-kind="card"].active')), 'editar: já vem com a forma salva marcada');
  await pick('#bePay', 'conta'); await L.submitModal(page); await L.sleep(300);
  L.ok((await bill()).pay === 'conta', 'editar: a troca é salva');
  if (await page.$('[data-bill-pay]')) {
    await page.$eval('[data-bill-pay]', b => b.click()); await L.sleep(400);
    L.ok(/^card:/.test(await pick('#bpPay', 'card')), 'lançar a conta: também usa a escolha nova');
    await L.closeModal(page);
  } else L.ok(false, 'lançar a conta: botão não encontrado');

  L.section('“+” do resumo');
  await L.tab(page, 'dashboard'); await L.sleep(200);
  const same = await page.evaluate(() => {
    const b = document.querySelector('[data-sum-more="2"]'); b.click();
    return b.isConnected && b.getAttribute('aria-expanded') === 'true' && !document.getElementById('sumD2').hidden && b.getAttribute('aria-label').startsWith(b.textContent.trim());   // o nome lido começa pelo texto à vista; aberto ou fechado vem do aria-expanded
  });
  L.ok(same, 'abre os detalhes na hora, sem redesenhar o resumo');
  await page.click('[data-sum-more="2"]');
  L.ok(await page.$eval('#sumD2', e => e.hidden), 'e fecha no segundo toque');
});
