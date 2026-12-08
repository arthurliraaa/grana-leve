// Salário lançado à mão (botão +) não pode continuar contando como “ainda vai entrar”; e o Início diz o que está previsto.
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);
  const month = L.monthKey(0);
  await L.patchDb(page, `
    u.accounts = [{id: 'a1', name: 'Nubank', initialBalance: 500, baseDate: '2000-01-01', baseAt: 0, createdAt: 1}];
    u.forecasts = [{id: 'f1', description: 'Salário', amount: 1830.62, date: arg.pay, recurring: true, category: 'salario', received: {},
      salary: {rule: {type: 'day', day: 25}, steps: [], months: {}}, createdAt: 1}];
  `, {pay: month + '-25'});
  await L.tab(page, 'dashboard'); await L.sleep(400);

  L.section('O Início diz o que ainda vai entrar');
  let st = await L.text(page, '#monthStatus');
  L.ok(/Com o que ainda vai entrar \(R\$\s?1\.830,62\)/.test(st) && /Ainda a entrar: Salário R\$\s?1\.830,62 \(dia 25\/11\)/.test(st), 'nomeia o que falta entrar, com o valor e o dia');
  await page.$eval('#monthStatus [data-open-forecasts]', e => e.click()); await L.sleep(400);
  L.ok(!(await page.$eval('#forecastPanel', e => e.hidden)), '“Ver as previsões” leva às Previstas, já abertas');

  L.section('Salário lançado pelo botão +');
  await page.click('#fabAdd'); await L.sleep(400);
  await page.$eval('#mType button[data-type=income]', e => e.click()); await L.sleep(150);
  await L.setVal(page, '#mAmount', '1830,62');
  await page.select('#mCategory', 'salario');
  await L.submitModal(page); await L.sleep(900);
  await L.tab(page, 'dashboard'); await L.sleep(400);
  st = await L.text(page, '#monthStatus');
  L.ok(!/Ainda a entrar|ainda vai entrar/.test(st), 'depois de lançar, o salário não aparece mais como “ainda vai entrar”');
  const d = await L.db(page);
  L.ok(!d.forecasts[0].received[month], 'nada é gravado na previsão: é só a visão (apagar o lançamento desfaz)');
  await L.reload(page); await L.tab(page, 'dashboard'); await L.sleep(500);
  L.ok(!/Ainda a entrar/.test(await L.text(page, '#monthStatus')), 'depois de recarregar continua valendo');

  L.section('Apagar o lançamento desfaz');
  await L.patchDb(page, `u.transactions = u.transactions.filter(t => t.category !== 'salario');`);
  await L.tab(page, 'dashboard'); await L.sleep(400);
  L.ok(/Ainda a entrar: Salário/.test(await L.text(page, '#monthStatus')), 'sem o lançamento, o salário volta a ser esperado');

  L.section('Ganho que não é salário não mexe na previsão');
  await page.click('#fabAdd'); await L.sleep(400);
  await page.$eval('#mType button[data-type=income]', e => e.click()); await L.sleep(150);
  await L.setVal(page, '#mAmount', '50');
  await page.select('#mCategory', 'outros_receita');
  await L.submitModal(page); await L.sleep(800);
  await L.tab(page, 'dashboard'); await L.sleep(400);
  L.ok(/Ainda a entrar: Salário/.test(await L.text(page, '#monthStatus')), 'um ganho de outra categoria deixa o salário como esperado');

  L.section('Salário lançado antes (dado antigo) também vale');
  await page.click('#fabAdd'); await L.sleep(400);
  await page.$eval('#mType button[data-type=income]', e => e.click()); await L.sleep(150);
  await L.setVal(page, '#mAmount', '1800');
  await page.select('#mCategory', 'salario');
  await L.submitModal(page); await L.sleep(900);
  await L.tab(page, 'dashboard'); await L.sleep(400);
  L.ok(!/Ainda a entrar: Salário/.test(await L.text(page, '#monthStatus')), 'um lançamento de valor um pouco diferente também cobre a previsão');
});
