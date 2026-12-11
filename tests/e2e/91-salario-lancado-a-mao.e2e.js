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
  L.ok(!/Previsto e não confirmado/.test(st), 'salário que ainda vai cair (dia 25) não é tratado como atrasado');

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

  L.section('Previsto que já devia ter caído: não é somado e pergunta');
  await L.patchDb(page, `u.transactions = u.transactions.filter(t => t.category !== 'salario'); u.forecasts[0].salary.rule = {type: 'day', day: 5}; u.forecasts[0].date = arg.d; u.forecasts[0].received = {};`, {d: month + '-05'});
  await L.reload(page); await L.tab(page, 'dashboard'); await L.sleep(600);
  if (await L.modalOpen(page)) await L.closeModal(page);
  st = await L.text(page, '#monthStatus');
  L.ok(/Previsto e não confirmado: Salário R\$\s?1\.830,62 \(era para 05\/11\)/.test(st) && !/Com o que ainda vai entrar/.test(st), 'a data passou: sai da conta do fim do mês e aparece como pergunta');
  L.ok(!!(await page.$('#monthStatus [data-salary-confirm]')) && !!(await page.$('#monthStatus [data-salary-skip]')), 'com “Registrar que caiu” e “Já lancei, não contar”');
  await page.$eval('#monthStatus [data-salary-skip]', e => e.click()); await L.sleep(400);
  await L.submitModal(page); await L.sleep(700);
  await L.tab(page, 'dashboard'); await L.sleep(400);
  L.ok(!/Previsto e não confirmado|Ainda a entrar/.test(await L.text(page, '#monthStatus')), '“Já lancei, não contar” tira a pergunta');

  L.section('Salário avulso repetido junto do plano de salário');
  await L.patchDb(page, `u.forecasts = [
    {id: 'avulso', description: 'Salário', amount: 1830.62, date: arg.d, recurring: true, category: 'salario', received: {}, createdAt: 1},
    {id: 'plano', description: 'Salário', amount: 1752.17, date: arg.d, recurring: true, category: 'salario', received: {[arg.m]: 1752.17}, salary: {rule: {type: 'day', day: 5}, steps: [], months: {}, jobName: 'Emprego principal'}, createdAt: 2}];`, {d: month + '-05', m: month});
  await L.reload(page); await L.tab(page, 'dashboard'); await L.sleep(600);
  if (await L.modalOpen(page)) await L.closeModal(page);
  st = await L.text(page, '#monthStatus');
  L.ok(/Parece repetido/.test(st) && !!(await page.$('#monthStatus [data-fc-del="avulso"]')) && !(await page.$('#monthStatus [data-fc-del="plano"]')), 'o salário avulso é apontado como repetido, com “Apagar este” (e o do plano não)');
  await page.$eval('#monthStatus [data-fc-del="avulso"]', e => e.click()); await L.sleep(400);
  let mt = await L.text(page, '#modalRoot');
  L.ok(/1\.830,62 por mês/.test(mt) && /Continua valendo: Salário \(Emprego principal\) \(R\$\s?1\.752,17\)/.test(mt), 'a confirmação mostra o que será apagado e o que continua valendo');
  await L.submitModal(page); await L.sleep(300);
  L.ok(/tem certeza/.test(await L.modalError(page)) && (await L.db(page)).forecasts.length === 2, 'salário: sem marcar “tenho certeza”, não apaga');
  await page.$eval('#modalRoot input[name=sure]', e => e.click());
  await L.submitModal(page); await L.sleep(600);
  const dFinal = await L.db(page);
  L.ok(dFinal.forecasts.length === 1 && dFinal.forecasts[0].id === 'plano' && !/Parece repetido|Previsto e não confirmado/.test(await L.text(page, '#monthStatus')), 'apagar o avulso deixa só o do plano, e o aviso some');
  await page.$eval('.toast-btn', e => e.click()); await L.sleep(600);
  L.ok((await L.db(page)).forecasts.length === 2, '“Desfazer” traz a previsão de volta');
});
