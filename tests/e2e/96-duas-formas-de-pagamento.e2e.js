// Uma compra paga com duas formas (ex.: dois cartões): no + e no simulador.
import * as L from './lib.js';

L.run(async ({page}) => {
  // Substitui o conteúdo do campo (seleciona tudo e digita), como a pessoa faria.
  const typeIn = async (sel, txt) => { await page.$eval(sel, e => { e.focus(); e.select(); }); await page.keyboard.type(L.moneyKeys(txt)); };
  await L.signup(page);
  await L.addCard(page, 'Cartão Azul', 2000, 28, 5);
  await L.addCard(page, 'Cartão Roxo', 1000, 28, 5);
  const d0 = await L.db(page);
  const azul = d0.cards.find(c => c.name === 'Cartão Azul').id, roxo = d0.cards.find(c => c.name === 'Cartão Roxo').id;

  L.section('Popup do +: duas formas');
  await L.tab(page, 'dashboard');
  await page.$eval('#fabAdd', e => e.click()); await L.sleep(400);
  L.ok(!!(await page.$('#mPay2Box')), 'o lançamento novo tem a opção “Pagar com mais de uma forma”');
  await page.type('#mAmount', '100'); await page.type('#mDesc', 'Tênis');
  await L.setVal(page, '#mPay', 'card:' + azul); await L.sleep(200);
  await page.$eval('#mMore', e => { e.open = true; }); await page.$eval('#mPay2Box', e => { e.open = true; });
  await L.setVal(page, '#mPay2', 'card:' + roxo);
  await page.type('#mAmount2', '30'); await L.sleep(200);
  L.ok(await page.$eval('#mAmount1', e => e.value) === '70', 'digitar 30 na segunda já preenche 70 na primeira');
  await page.$eval('#mAmount1', e => { e.value = ''; }); await page.type('#mAmount1', '60'); await L.sleep(200);
  L.ok(await page.$eval('#mAmount2', e => e.value) === '40', 'digitar 60 na primeira já preenche 40 na segunda');
  await page.$eval('#mAmount', e => { e.value = ''; }); await page.type('#mAmount', '200'); await L.sleep(200);
  L.ok(await page.$eval('#mAmount2', e => e.value) === '140' && await page.$eval('#mAmount1', e => e.value) === '60', 'mudar o total mantém a parte digitada por último e acerta a outra (60 + 140)');
  await page.$eval('#mAmount', e => { e.value = ''; }); await page.type('#mAmount', '100');
  await page.$eval('#mAmount1', e => { e.value = ''; }); await page.type('#mAmount1', '70'); await L.sleep(200);
  L.ok(/Primeira forma: R\$\s?70,00 · segunda: R\$\s?30,00 · total R\$\s?100,00/.test(await L.text(page, '#mPay2Hint')), 'o texto mostra como o total se divide (70 + 30)');
  L.ok(await page.$eval('#mInstall2Field', e => !e.hidden), 'a segunda forma no cartão permite parcelar');
  await page.$eval('#mInstall2', e => { e.value = '3'; e.dispatchEvent(new Event('input', {bubbles: true})); });
  await L.submitModal(page); await L.sleep(500);
  let d = await L.db(page);
  const tn = d.transactions.filter(t => /Tênis/.test(t.description));
  const a1 = tn.filter(t => t.cardId === azul), a2 = tn.filter(t => t.cardId === roxo);
  L.ok(a1.length === 1 && a1[0].amount === 70, 'no primeiro cartão: 1 lançamento de R$ 70,00 (' + a1.map(t => t.amount).join('+') + ')');
  L.ok(a2.length === 3 && Math.abs(a2.reduce((s, t) => s + t.amount, 0) - 30) < 0.005, 'no segundo: 3 parcelas que somam R$ 30,00 (' + a2.map(t => t.amount).join('+') + ')');
  L.ok(tn.every(t => t.type === 'expense' && t.category), 'todos são gastos com categoria');

  L.section('Popup: validação');
  await page.$eval('#fabAdd', e => e.click()); await L.sleep(400);
  await page.type('#mAmount', '50'); await L.setVal(page, '#mPay', 'card:' + azul);
  await page.$eval('#mMore', e => { e.open = true; }); await page.$eval('#mPay2Box', e => { e.open = true; });
  await page.type('#mAmount2', '50');
  await L.submitModal(page); await L.sleep(300);
  L.ok(/precisa ser menor que o total/.test(await L.text(page, '.modal')), 'segunda forma igual ao total é recusada');
  await page.keyboard.press('Escape'); await L.sleep(300);

  L.section('Simulador: duas formas');
  await L.tab(page, 'lancamentos'); await page.$eval('#segbtn-simular', e => e.click()); await L.sleep(300);
  await page.type('#simName', 'Geladeira'); await page.type('#simAmount', '1.200');
  await L.setVal(page, '#simPay', 'card:' + azul); await L.sleep(200);
  await page.$eval('#simPay2Box', e => { e.open = true; });
  await L.setVal(page, '#simPay2', 'card:' + roxo);
  await page.type('#simAmount1', '900'); await L.sleep(300);
  L.ok(await page.$eval('#simAmount2', e => e.value) === '300', 'no simulador, digitar 900 na primeira já preenche 300 na segunda');
  L.ok(/Primeira forma: R\$\s?900,00 · segunda: R\$\s?300,00/.test(await L.text(page, '#simPay2Hint')), 'e o texto mostra a divisão');
  await page.$eval('#simN', e => { e.value = '3'; e.dispatchEvent(new Event('input', {bubbles: true})); }); await L.sleep(300);
  L.ok(await page.$eval('[data-card2]', e => !e.hidden), 'a segunda forma no cartão mostra as parcelas dela');
  await page.$eval('#simN2', e => { e.value = '3'; e.dispatchEvent(new Event('input', {bubbles: true})); }); await L.sleep(300);
  let r = await L.text(page, '#simResult');
  L.ok(/1ª forma \(R\$\s?900,00\)/.test(r) && /2ª forma \(R\$\s?300,00\)/.test(r), 'as notas explicam cada forma, com a sua parte');
  L.ok((await page.$$('#simResult .sim-limit')).length === 2 && /Cartão Azul/.test(r) && /Cartão Roxo/.test(r), 'mostra o limite dos dois cartões');
  // Passa do limite do Roxo (1000): 1.100 nele.
  await page.$eval('#simAmount2', e => { e.value = ''; }); await typeIn('#simAmount2', '1.100'); await L.sleep(300);
  r = await L.text(page, '#simResult');
  L.ok(/Não cabe no limite do cartão/.test(r) && /Cartão Roxo/.test(r), 'se uma das partes passa do limite, avisa qual cartão');
  await typeIn('#simAmount2', '1.200'); await L.sleep(300);
  L.ok(/menor que o valor total/.test(await L.text(page, '#simResult')), 'segunda forma igual ao total é recusada');
  await typeIn('#simAmount2', '300'); await L.sleep(300);
  await page.$eval('#simSubmit', e => e.click()); await L.sleep(600);
  d = await L.db(page);
  const g = d.transactions.filter(t => /Geladeira/.test(t.description));
  const g1 = g.filter(t => t.cardId === azul), g2 = g.filter(t => t.cardId === roxo);
  L.ok(g1.length === 3 && Math.abs(g1.reduce((s, t) => s + t.amount, 0) - 900) < 0.005, 'registrou 900 no Azul em 3x (' + g1.map(t => t.amount).join('+') + ')');
  L.ok(g2.length === 3 && Math.abs(g2.reduce((s, t) => s + t.amount, 0) - 300) < 0.005, 'e 300 no Roxo em 3x (' + g2.map(t => t.amount).join('+') + ')');
});
