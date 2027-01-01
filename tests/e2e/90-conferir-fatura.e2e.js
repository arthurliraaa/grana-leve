// “Conferir fatura”: sem arquivo (total do banco, diferença, marcas guardadas, anotar o que falta) e com o arquivo da fatura
// (o que falta, o que só está no app, valor diferente), adicionando com um toque.
import * as L from './lib.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

L.run(async ({page}) => {
  await L.signup(page);
  await L.addCard(page, 'Nubank', 9000, 28, 5);
  const card = (await L.db(page)).cards[0];
  const day = L.monthKey(0) + '-10';
  await L.patchDb(page, `
    const t = (id, o) => u.transactions.push(Object.assign({id, type: 'expense', category: 'lazer', createdAt: 1, paymentMethod: 'cartao', cardId: arg.card, date: arg.day}, o));
    t('mercado', {amount: 150, description: 'Mercado'});
    t('stream1', {amount: 39.9, description: 'Streaming'});
    t('stream2', {amount: 39.9, description: 'Streaming'});
    t('farmacia', {amount: 79.9, description: 'Farmacia'});
    t('estac', {amount: 15, description: 'Estacionamento', date: arg.later});
  `, {card: card.id, day, later: L.monthKey(0) + '-14'});
  const key = await page.evaluate(async (c, d) => { const {invoiceKeyFor} = await import('/js/domain/cards.js'); return invoiceKeyFor(d, c); }, card, day);
  const open = async () => { await L.tab(page, 'cartoes'); await L.sleep(300);
    const label = await page.evaluate(async (c, k) => { const {invoiceLabel} = await import('/js/domain/cards.js'); return invoiceLabel(k, c); }, card, key);
    for (let i = 0; i < 3; i++){ const now = await page.$eval('#bankList .cc-invoice .inv-nav span:nth-child(2)', e => e.textContent); if (now.includes(label)) break; await page.$eval('[data-inv-shift][data-dir="1"]', e => e.click()); await L.sleep(200); }
    await page.$eval('[data-inv-check]', e => e.click()); await L.sleep(600); };
  const body = () => L.text(page, '#rcBody');

  L.section('Sem arquivo');
  await open();
  L.ok(await L.modalTitle(page) === 'Conferir fatura · Nubank', 'o botão do cartão abre a conferência');
  L.ok(/No app\s*R\$\s?324,70/.test(await body()) && /Digite acima o total/.test(await body()), 'mostra o total no app e pede o do banco');
  await L.setVal(page, '#rcBank', '414,60'); await L.sleep(200);
  L.ok(/Faltam no app R\$\s?89,90/.test(await body()), 'banco maior: faltam 89,90');
  await L.setVal(page, '#rcBank', '284,80'); await L.sleep(200);
  let txt = await body();
  L.ok(/Há R\$\s?39,90 a mais no app/.test(txt) && /pode ser a sobra/.test(txt), 'banco menor: aponta o item que sozinho explica a sobra');
  await page.$eval('[data-rc-tick="mercado"]', e => e.click()); await L.sleep(200);
  L.ok(/1 de 5 conferidos \(R\$\s?150,00\)/.test(await body()), 'marca o que já conferiu e soma');
  await L.closeModal(page);
  await open();
  L.ok(await page.$eval('[data-rc-tick="mercado"]', e => e.checked) && Number(await page.$eval('#rcBank', e => e.value)) === 284.8, 'ao voltar, o total e as marcas continuam');

  L.section('Anotar o que falta');
  await L.setVal(page, '#rcBank', '374,70'); await L.sleep(200);
  await page.$eval('[data-rc-diff]', e => e.click()); await L.sleep(500);
  L.ok(await L.modalTitle(page) === 'Novo lançamento' && await page.$eval('#mAmount', e => /50/.test(e.value)) && await page.$eval('#mPay', (e, id) => e.value === 'card:' + id, card.id), 'abre o lançamento já com o valor e o cartão');
  await page.type('#mDesc', 'Padaria'); await L.submitModal(page); await L.sleep(700);
  L.ok(await L.modalTitle(page) === 'Conferir fatura · Nubank' && /O total bate com o banco/.test(await body()), 'volta para a conferência e o total agora bate');
  await L.closeModal(page);
  await L.patchDb(page, `u.transactions = u.transactions.filter(t => t.description !== 'Padaria');`);

  L.section('Com o arquivo do banco');
  const br = d => d.split('-').reverse().join('/');
  const csv = ['data;descricao;valor', br(day) + ';MERCADO CENTRAL;150,00', br(L.monthKey(0) + '-12') + ';STREAMING;39,90', br(day) + ';FARMACIA SAO JOAO;89,90', br(L.monthKey(0) + '-15') + ';POSTO SHELL;120,00', br(L.monthKey(0) + '-16') + ';LIVRARIA;45,50'].join('\n');
  const file = path.join(os.tmpdir(), 'fatura-conferir-' + process.pid + '.csv');
  fs.writeFileSync(file, csv);
  await open();
  await (await page.$('#rcFile')).uploadFile(file); await L.sleep(900);
  txt = await body();
  L.ok(/No banco\s*R\$\s?445,30/.test(txt) && /No app\s*R\$\s?324,70/.test(txt), 'compara os totais do arquivo e do app');
  L.ok(/Falta no app 2/.test(txt) && /POSTO SHELL/.test(txt) && /LIVRARIA/.test(txt), 'o que está no banco e falta no app');
  L.ok(/Valor diferente 1/.test(txt) && /no banco: R\$\s?89,90/.test(txt), 'mesma compra com outro valor');
  L.ok(/Só no app 2/.test(txt) && /Estacionamento/.test(txt), 'o que só está no app (o streaming repetido e o estacionamento)');
  L.ok(/Conferem 2/.test(txt), 'mercado e streaming conferem, mesmo com data diferente');
  await page.setViewport({width: 390, height: 800}); await L.sleep(300);
  L.ok(await L.noHorizontalScroll(page) && await page.$eval('#modalRoot .modal-scroll', f => f.scrollWidth <= f.clientWidth + 1), 'cabe no celular');
  if (process.env.SHOT_DIR) await page.screenshot({path: process.env.SHOT_DIR + '/conferir-celular.png'});
  await page.setViewport({width: 1200, height: 900});
  await page.$eval('[data-rc-add-all]', e => e.click()); await L.sleep(800);
  txt = await body();
  let d = await L.db(page);
  L.ok(!/Falta no app/.test(txt) && /Conferem 4/.test(txt) && d.transactions.filter(t => ['POSTO SHELL', 'LIVRARIA'].includes(t.description) && t.cardId === card.id).length === 2, 'adicionar com um toque grava no cartão e a lista se atualiza');
  await page.$eval('.toast-btn', e => e.click()); await L.sleep(700);
  d = await L.db(page);
  L.ok(!d.transactions.some(t => t.description === 'LIVRARIA') && /Falta no app 2/.test(await body()), '“Desfazer” tira o que foi adicionado');
  await page.$eval('[data-rc-open="farmacia"]', e => e.click()); await L.sleep(500);
  L.ok(await L.modalTitle(page) === 'Editar lançamento', '“Corrigir” abre o lançamento');
  await L.setVal(page, '#mAmount', '89,90'); await L.submitModal(page); await L.sleep(700);
  L.ok(await L.modalTitle(page) === 'Conferir fatura · Nubank' && !/Valor diferente/.test(await body()), 'depois de corrigir, volta à comparação sem a diferença');
  await page.$eval('[data-rc-clear]', e => e.click()); await L.sleep(200);
  L.ok(!(await page.$eval('#rcManualHead', e => e.hidden)), 'tirando o arquivo volta a conferência manual');
  await L.closeModal(page);
  fs.unlinkSync(file);
});
