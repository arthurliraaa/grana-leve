// Formatos digitados: valores no jeito brasileiro ("1.500,00"), chave Pix e WhatsApp.
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);
  // Teclas de verdade, uma a uma (L.moneyKeys não entra aqui).
  const press = async (sel, keys) => { await page.$eval(sel, el => { el.focus(); el.select(); }); await page.keyboard.press('Backspace'); await page.keyboard.type(keys); };
  const shown = sel => page.evaluate(s => import('/js/ui/money-input.js').then(m => m.rawMoneyText(document.querySelector(s))), sel);
  const back = async n => { for (let i = 0; i < n; i++) await page.keyboard.press('Backspace'); };

  L.section('Valor digitado como no app do banco');
  await page.click('#fabAdd'); await L.sleep(150);
  L.ok(await page.$eval('#mAmount', el => el.type === 'text' && el.inputMode === 'numeric' && el.placeholder === '0,00'), 'abre com 0,00 de guia e teclado só de números');
  await page.focus('#mAmount');
  const steps = []; for (const k of '1250'){ await page.keyboard.type(k); steps.push(await shown('#mAmount')); }
  L.ok(steps.join(' ') === '0,01 0,12 1,25 12,50', 'os números entram pelos centavos: ' + steps.join(' → '));
  await back(1); L.ok(await shown('#mAmount') === '1,25', 'apagar tira o último número');
  await page.$eval('#mAmount', el => el.setSelectionRange(1, 1)); await page.keyboard.type('9');
  L.ok(await shown('#mAmount') === '12,59', 'com o cursor no meio, o número entra no fim do mesmo jeito');
  await back(4); L.ok(await shown('#mAmount') === '' && await page.$eval('#mAmount', el => el.value) === '', 'apagou tudo: volta a ficar vazio');
  await press('#mAmount', 'abc32,50'); L.ok(await shown('#mAmount') === '32,50', 'letras não entram, e quem digita a vírgula chega ao mesmo valor');
  await page.$eval('#mAmount', el => el.select()); await page.keyboard.type('7'); L.ok(await shown('#mAmount') === '0,07', 'selecionar tudo e digitar começa de novo');
  await page.$eval('#mAmount', el => { const d = new DataTransfer(); d.setData('text', 'R$ 1.500'); el.dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true})); });
  L.ok(await shown('#mAmount') === '1.500,00', 'valor colado vale pelo que está escrito: “R$ 1.500” é 1.500,00');
  await page.type('#mDesc', 'Salário teste');
  await L.submitModal(page); await L.sleep(200);
  let tx = (await L.db(page)).transactions.find(t => t.description === 'Salário teste');
  L.ok(tx && tx.amount === 1500, 'e é gravado como R$ 1.500,00');

  await page.click('#fabAdd'); await L.sleep(150);
  await press('#mAmount', '-'); await page.click('#mDesc'); await L.sleep(50);
  L.ok(await page.$eval('#mAmount', el => el.classList.contains('is-invalid') && el.getAttribute('aria-invalid') === 'true'), 'só o sinal de menos fica marcado como valor errado');
  await L.submitModal(page); await L.sleep(150);
  L.ok(await L.modalOpen(page) && (await L.modalError(page)).length > 0, 'e o lançamento não é salvo');
  await press('#mAmount', '3250'); await page.type('#mDesc', 'Lanche teste');

  L.section('Dividir em porcentagem continua digitando a porcentagem');
  await page.$eval('#mMore', el => { el.open = true; }); await page.$eval('#mOthers', el => { el.open = true; }); await page.$eval('#mSplit', el => el.click()); await L.sleep(200);
  await page.$eval('#mSplitRows .sp-val', el => { el.focus(); el.select(); }); await page.keyboard.type('1000');
  L.ok(await shown('#mSplitRows .sp-val') === '10,00', 'em reais, pelos centavos');
  await page.$eval('input[name=mSplitMode][value=pct]', el => el.click()); await L.sleep(100);
  await page.$eval('#mSplitRows .sp-val', el => { el.focus(); el.select(); }); await page.keyboard.type('33,5');
  L.ok(await shown('#mSplitRows .sp-val') === '33,5' && await page.$eval('#mSplitRows .sp-val', el => el.value === '33.5' && el.inputMode === 'decimal'), 'em porcentagem, 33,5 é 33,5%');
  await page.$eval('input[name=mSplitMode][value=valor]', el => el.click()); await L.sleep(100);
  await page.$eval('#mSplit', el => el.click()); await L.sleep(100);
  await L.submitModal(page); await L.sleep(200);
  tx = (await L.db(page)).transactions.find(t => t.description === 'Lanche teste');
  L.ok(tx && tx.amount === 32.5, '“3250” é gravado como R$ 32,50');

  L.section('Editar mostra o valor formatado');
  const id = (await L.db(page)).transactions.find(t => t.description === 'Salário teste').id;
  await L.tab(page, 'lancamentos');
  await page.$eval('[data-edit-tx="' + id + '"]', el => el.click()); await L.sleep(200);
  L.ok(await page.evaluate(() => import('/js/ui/money-input.js').then(m => m.rawMoneyText(document.getElementById('mAmount')))) === '1.500,00', 'o popup de edição abre com 1.500,00');
  L.ok(await page.$eval('#mAmount', el => el.value) === '1500', 'e o app continua lendo 1500');
  await L.closeModal(page);

  L.section('Limite do planejamento');
  await L.tab(page, 'limites');
  const lim = await page.$('[data-budget-cat]:not([disabled])');
  if (lim){
    const cat = await lim.evaluate(el => el.getAttribute('data-budget-cat'));
    await lim.evaluate(el => { el.focus(); el.select(); });
    await page.keyboard.type('120000');
    await page.keyboard.press('Tab'); await L.sleep(250);
    const u = await L.db(page);
    const saved = (u.budgets || []).map(b => b.limits ? b.limits[cat] : (b.id === cat ? b.limit : undefined)).filter(v => v !== undefined);
    L.ok(saved.includes(1200), 'limite “120000” é gravado como R$ 1.200,00');
  } else L.ok(false, 'campo de limite encontrado');

  L.section('Cobrança: chave Pix e WhatsApp');
  await L.patchDb(page, `u.receivables = (u.receivables || []).concat([{id: 'r1', person: 'Bia Souza', kind: 'emprestimo', description: 'Ingresso',
    totalAmount: 80, receivedAmount: 0, urgency: 'media', createdAt: 1}]);`);
  await page.evaluate(() => { window.open = (u) => { window.__opened = u; return null; }; });
  await L.tab(page, 'receber');
  await page.$eval('[data-recv-charge="r1"]', el => el.click()); await L.sleep(200);
  await page.$eval('#chargePixOn', el => el.click()); await L.sleep(80);
  await page.type('#chargePix', '529.982.247-24');
  await L.submitModal(page);
  L.ok(/CPF/.test(await L.modalError(page)), 'CPF com dígito errado: avisa antes de mandar');
  await page.$eval('#chargePix', el => { el.value = ''; }); await page.type('#chargePix', '529.982.247-25');
  await page.type('#chargePhone', '98888-7777');
  await L.submitModal(page);
  L.ok(/DDD/.test(await L.modalError(page)), 'WhatsApp sem DDD: pede o DDD');
  await page.$eval('#chargePhone', el => { el.value = ''; }); await page.type('#chargePhone', '011 98888-7777');
  await L.submitModal(page); await L.sleep(150);
  L.ok(/wa\.me\/5511988887777\?/.test(await page.evaluate(() => window.__opened || '')), 'o 0 da ligação interurbana sai e entra o 55');
});
