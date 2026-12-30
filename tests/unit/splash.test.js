import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SPLASH_MARK} from '../../js/ui/splash.js';

test('a tela de carregamento do HTML usa a mesma marca do splash.js (não pode ficar desatualizada)', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const bloco = html.match(/<div id="splash"[\s\S]*?<\/svg>/)[0];
  assert.ok(bloco.includes(SPLASH_MARK), 'o SVG de #splash em index.html precisa ser igual a SPLASH_MARK (js/ui/splash.js)');
  assert.ok(html.indexOf('id="splash"') < html.indexOf('id="viewLanding"'), 'a tela de carregamento vem antes do app (pinta primeiro)');
});
