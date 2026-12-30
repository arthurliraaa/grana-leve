// Formulários de cadastro ficam recolhidos no computador: a lista aparece primeiro e um botão abre o formulário.
import * as L from './lib.js';

L.run(async ({page}) => {
  const shown = sel => page.$eval(sel, e => e.getBoundingClientRect().height > 0);
  const press = id => page.$eval('[data-toggle-form="' + id + '"]', e => e.click());
  await L.signup(page);
  await page.setViewport({width: 1200, height: 900});

  L.section('Bancos e vales (computador)');
  await L.tab(page, 'cartoes'); await L.sleep(200);
  L.ok(await shown('#accountForm') && !(await shown('[data-toggle-form="bankFormBox"]')), 'sem nenhum banco, o formulário já está aberto');
  L.ok(!(await shown('#voucherForm')) && await shown('[data-toggle-form="voucherFormBox"]'), 'vale: recolhido, com botão');
  await page.type('#accName', 'Nubank'); await page.type('#accBalance', '100');
  await page.click('#accountForm button[type=submit]'); await L.sleep(300);
  L.ok(!(await shown('#accountForm')) && /Nubank/.test(await L.text(page, '#bankList')), 'depois de cadastrar, recolhe e mostra o banco');
  await press('bankFormBox'); await L.sleep(150);
  L.ok(await shown('#accountForm') && await page.evaluate(() => document.activeElement.id) === 'accName', '“Novo banco ou cartão” abre com o cursor no nome');
  L.ok(await L.text(page, '[data-toggle-form="bankFormBox"]') === 'Fechar o formulário', 'o botão passa a fechar');
  await press('bankFormBox'); await L.sleep(150);
  L.ok(!(await shown('#accountForm')), 'outro clique fecha');

  L.section('Contas fixas (computador)');
  await L.tab(page, 'fixas'); await L.sleep(200);
  L.ok(await shown('#billForm'), 'sem contas fixas, o formulário já está aberto');
  await page.type('#billName', 'Internet'); await page.type('#billAmount', '100'); await page.type('#billDay', '10');
  await page.click('#billForm button[type=submit]'); await L.sleep(400);
  L.ok(!(await shown('#billForm')) && await shown('[data-toggle-form="billFormCard"]'), 'com conta fixa, fica recolhido');

  L.section('Compromissos (computador)');
  for (const [sub, id] of [['dividas', 'debtFormCard'], ['receber', 'recvFormCard']]){
    await L.tab(page, sub); await L.sleep(200);
    L.ok(!(await shown('#' + id)), sub + ': recolhido');
    L.ok(await page.$eval('[data-toggle-form="' + id + '"]', e => e.getBoundingClientRect().width) < 320, sub + ': o botão não estica');
    await press(id); await L.sleep(150);
    L.ok(await shown('#' + id), sub + ': o botão abre');
  }
});
