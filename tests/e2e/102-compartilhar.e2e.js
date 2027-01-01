// "Compartilhar" do celular (share_target): o service worker recebe o arquivo ou o texto e o app abre para conferir.
import * as L from './lib.js';

const OFX = 'OFXHEADER:100\nDATA:OFXSGML\n\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKACCTFROM><BANKID>260<ACCTID>123<ACCTTYPE>CHECKING</BANKACCTFROM><BANKTRANLIST>' +
  '<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261110<TRNAMT>-45.90<FITID>a1<MEMO>PADARIA CENTRAL</STMTTRN></BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>';
// Como o celular faz: abre uma página nova com um POST (de fora do app, que não pode enviar formulários). Assim vale até com a página anterior
// ainda sem service worker no comando, o que acontece quando ela abriu no meio da instalação.
async function share(page, o){
  await page.goto('about:blank');
  await page.setContent('<form method="post" enctype="multipart/form-data" action="' + L.BASE + 'compartilhar"><input name="texto"><input type="file" name="arquivo"></form>');
  const [res] = await Promise.all([page.waitForNavigation({waitUntil: 'domcontentloaded'}), page.evaluate(x => {
    const f = document.querySelector('form');
    f.texto.value = x.text || '';
    if (x.file){ const d = new DataTransfer(); d.items.add(new File([x.file], x.name, {type: 'application/octet-stream'})); f.arquivo.files = d.files; }
    f.submit();
  }, o)]);
  L.ok(!!res && res.ok() && new URL(page.url()).pathname === new URL(L.BASE).pathname, 'o app recebe e abre');
  await L.sleep(1500);
}
const left = page => page.evaluate(() => caches.has('grana-leve-share'));

L.run(async ({page}) => {
  await L.signup(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));

  L.section('Texto do banco');
  await share(page, {text: 'Compra aprovada no cartão final 1234 R$ 58,90 em PADARIA CENTRAL'});
  L.ok(await L.modalTitle(page) === 'Conferir o que chegou', 'abre a janela para conferir');
  L.ok(await page.$eval('[data-preview] [data-f="amount"]', el => /58[.,]90?/.test(el.value)), 'com o valor da compra, não o número do cartão');
  L.ok((await L.db(page)).transactions.length === 0, 'nada é salvo sem conferir');
  L.ok(!(await left(page)), 'o que chegou é apagado depois de lido');
  await page.click('[data-preview-save]'); await L.sleep(300);
  L.ok((await L.db(page)).transactions.some(t => t.amount === 58.9 && t.type === 'expense'), 'salvar registra o gasto');
  await L.closeModal(page);

  L.section('Arquivo do banco');
  await share(page, {file: OFX, name: 'extrato.ofx'});
  L.ok(await L.modalTitle(page) === 'Importar extrato' && !(await page.$eval('#isReview', el => el.disabled)), 'abre a importação com o arquivo já lido');
  await page.click('#isReview'); await L.sleep(150);
  L.ok(/PADARIA CENTRAL/i.test(await L.text(page, '#isList')) && /extrato\.ofx/.test(await L.text(page, '#isTitle')), 'mostra os lançamentos para conferir');
  await L.closeModal(page);

  L.section('Sem conteúdo');
  await share(page, {text: ' '});
  L.ok(/vazio|Não recebi/.test(await L.text(page, 'body')), 'avisa quando nada chegou');
  await L.reload(page); await L.sleep(400);
  L.ok(!(await L.modalOpen(page)), 'recarregar não abre de novo');
});
