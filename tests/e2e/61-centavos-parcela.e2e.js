// A2-07: parcela do "A receber" e "Dividir igualmente" contam em centavos (2,26 em 2x é 1,13, não 1,12).
import * as L from './lib.js';

L.run(async ({page}) => {
  await L.signup(page);

  L.section('A receber de 2,26 em 2x');
  await L.tab(page, 'receber');
  await page.type('#recvPerson', 'Maria');
  await page.type('#recvTotal', '2,26');
  await page.click('#recvForm [data-for="recvInstall"][data-step="1"]');
  await page.click('#recvForm button[type=submit]'); await L.sleep(250);
  const r = (await L.db(page)).receivables.find(x => x.person === 'Maria');
  L.ok(r && r.installmentAmount === 1.13, 'parcela de 1,13 (' + (r && r.installmentAmount) + ')');

  L.section('Dividir igualmente 2,26 com uma pessoa');
  await L.tab(page, 'lancamentos');
  await page.type('#txAmount', '2,26');
  await page.click('#txForOtherField summary');
  await page.click('#txSplit');
  await page.type('#txSplitRows .split-row:nth-child(1) .sp-name', 'Ana');
  await page.click('#txSplitEqual');
  const summary = await L.text(page, '#txSplitSummary');
  L.ok(/Ana R\$\s?1,13/.test(summary), 'Ana fica com 1,13 (' + summary + ')');
});
