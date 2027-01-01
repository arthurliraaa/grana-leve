// Repetir um gasto de sempre com um toque e o resumo da semana no Início. Relógio fixo: terça, 17/11/2026.
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);

  L.section('Repetir um gasto');
  await page.click('#fabAdd'); await L.sleep(150);
  L.ok(!(await page.$('#mAgain')), 'sem nada repetido, não aparece');
  await L.closeModal(page);
  await L.addTx(page, {amount: 9.5, desc: 'Café', category: 'lazer', date: '2026-11-10'});
  await L.addTx(page, {amount: 10.5, desc: 'café', category: 'lazer', date: '2026-11-16'});
  await page.click('#fabAdd'); await L.sleep(150);
  L.ok(/café\s+R\$\s10,50/.test(await L.text(page, '#mAgain')), 'mostra o gasto repetido com o último valor');
  await page.click('#mAgain [data-m-again]'); await L.sleep(100);
  const f = await page.evaluate(() => ({a: document.getElementById('mAmount').value, d: document.getElementById('mDesc').value, c: document.getElementById('mCategory').value, day: document.getElementById('mDate').value, b: document.querySelector('.modal-actions [type=submit]').textContent}));
  L.ok(Number(f.a) === 10.5 && f.d === 'café' && f.c === 'lazer' && f.day === '2026-11-17', 'um toque preenche valor, descrição e categoria, com a data de hoje');
  L.ok(/10,50/.test(f.b) && (await L.db(page)).transactions.length === 2, 'nada é salvo antes de conferir');
  await L.submitModal(page); await L.sleep(250);
  const d = await L.db(page), last = d.transactions.find(t => t.date === '2026-11-17');
  L.ok(d.transactions.length === 3 && last && last.amount === 10.5 && last.category === 'lazer', 'salvar registra o gasto');
  await page.click('#fabAdd'); await L.sleep(150);
  await page.click('#mType button[data-type="income"]'); await L.sleep(80);
  L.ok(await page.$eval('#mAgain', el => el.hidden), 'some quando é ganho');
  await L.closeModal(page);

  L.section('Resumo da semana');
  await L.tab(page, 'inicio'); await L.sleep(200);
  L.ok(/Nesta semana você gastou R\$\s21,00, R\$\s11,50 a mais que até terça da semana passada/.test(await L.text(page, '.week-line')), 'soma de segunda até hoje e compara com os mesmos dias');
  L.ok(await L.noHorizontalScroll(page), 'sem rolagem para o lado');
});
