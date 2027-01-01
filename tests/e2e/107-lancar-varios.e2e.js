// Novo lançamento: a janela continua aberta depois de salvar, limpa para o próximo, e mostra a animação de “registrado”.
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);
  const val = sel => page.$eval(sel, e => e.value);
  const count = async () => (await L.db(page)).transactions.length;

  L.section('Um atrás do outro');
  await page.click('#fabAdd'); await L.sleep(150);
  await L.setVal(page, '#mAmount', 30); await L.setVal(page, '#mDesc', 'Padaria'); await L.setVal(page, '#mDate', '2026-11-16');
  await L.setVal(page, '#mPay', 'vale'); await L.setVal(page, '#mCategory', 'alimentacao');
  await L.submitModal(page, {keep: true});
  L.ok(await L.modalTitle(page) === 'Novo lançamento' && await count() === 1, 'salva e a janela continua aberta');
  L.ok(await val('#mAmount') === '' && await val('#mDesc') === '' && await val('#mCategory') === '', 'valor, descrição e categoria voltam vazios');
  L.ok(await val('#mDate') === '2026-11-16' && await val('#mPay') === 'vale', 'data e forma de pagamento ficam para o próximo');
  L.ok(/Gasto de R\$\s?30,00 em .+ registrado\./.test(await L.text(page, '#mSaved')), 'mostra o que acabou de ser salvo');
  L.ok(await L.text(page, '#modalRoot .modal-actions [data-modal-close]') === 'Concluir', '“Cancelar” vira “Concluir”');
  await L.setVal(page, '#mAmount', 12);
  await L.submitModal(page, {keep: true});
  L.ok(await count() === 2, 'o segundo também é salvo');
  await page.click('[data-m-undo]'); await L.sleep(250);
  L.ok(await count() === 1 && /desfeito/.test(await L.text(page, '#mSaved')), '“Desfazer” apaga só o último, sem fechar');
  await page.click('#mType button[data-type="income"]'); await L.setVal(page, '#mAmount', 100);
  await L.submitModal(page, {keep: true});
  L.ok(await page.$eval('#mType .active', e => e.textContent) === 'Ganho' && /Ganho de/.test(await L.text(page, '#mSaved')), 'o tipo Ganho também fica');
  await page.click('#modalRoot .modal-actions [data-modal-close]'); await L.sleep(150);
  L.ok(!(await L.modalOpen(page)) && await count() === 2, '“Concluir” fecha sem salvar nada a mais');

  L.section('Aviso do orçamento');
  await L.patchDb(page, "u.budgets = [{id: 'plan-2026-11', month: '2026-11', limits: {lazer: 50}}];");
  await page.click('#fabAdd'); await L.sleep(150);
  await L.setVal(page, '#mAmount', 60); await L.setVal(page, '#mCategory', 'lazer');
  await L.submitModal(page, {keep: true}); await L.sleep(8800);
  L.ok(await L.modalTitle(page) === 'Novo lançamento', 'não interrompe quem está lançando');
  await L.closeModal(page); await L.sleep(700);
  L.ok(/orçamento/.test(await L.modalTitle(page) || ''), 'aparece quando a janela fecha, mesmo depois de um tempo');
  await L.closeModal(page);

  L.section('Animação');
  await page.emulateMediaFeatures([{name: 'prefers-reduced-motion', value: 'no-preference'}]);
  await page.setViewport({width: 390, height: 844, hasTouch: true, isMobile: true}); await L.sleep(400);
  const before = await count();
  await page.$eval('#fabAdd', e => e.click()); await L.sleep(600);
  await L.setVal(page, '#mAmount', 45.9); await L.setVal(page, '#mCategory', 'lazer');
  await page.$eval('#modalRoot .modal-actions [type=submit]', e => e.click()); await L.sleep(800);
  L.ok(/45,90.*Gasto registrado/.test(await L.text(page, '.saved-pop')), 'o ✓ aparece com o valor');
  L.ok(await page.$eval('#modalRoot form', e => e.inert), 'o formulário fica travado: não grava duas vezes');
  if (process.env.SHOT) await page.screenshot({path: process.env.SHOT + '/saved.png'});
  await L.sleep(1100);
  L.ok(!(await page.$('.saved-pop')) && await val('#mAmount') === '' && await count() === before + 1, 'some e deixa a janela pronta para o próximo');
  if (process.env.SHOT) await page.screenshot({path: process.env.SHOT + '/next.png'});
  L.ok(await L.noHorizontalScroll(page), 'sem rolagem para o lado');
});
