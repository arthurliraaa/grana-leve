import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const DIR = new URL('../../css/', import.meta.url);
const files = readdirSync(DIR).filter(f => f.endsWith('.css'));

// Uma chave aberta a mais no CSS faz o navegador ignorar tudo o que vem depois, sem erro nenhum.
for (const f of files) test('css/' + f + ' tem as chaves equilibradas', () => {
  const css = readFileSync(new URL(f, DIR), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"]*"|'[^']*'/g, '""');
  let depth = 0, line = 1;
  for (const c of css){
    if (c === '\n') line++;
    if (c === '{') depth++;
    if (c === '}'){ depth--; assert.ok(depth >= 0, 'chave fechada sem abrir perto da linha ' + line); }
  }
  assert.equal(depth, 0, 'há ' + depth + ' chave(s) aberta(s) sem fechar');
});

// O estilo é dividido em arquivos: cada um precisa ser importado pelo style.css e guardado para abrir sem internet.
test('todo arquivo de css/ é importado pelo style.css e está no SHELL do sw.js', () => {
  const index = readFileSync(new URL('style.css', DIR), 'utf8'), sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
  for (const f of files){
    assert.ok(sw.includes("'css/" + f + "'"), 'css/' + f + ' falta na lista SHELL do sw.js');
    if (f !== 'style.css') assert.ok(index.includes('@import "' + f + '"'), 'css/' + f + ' não é importado pelo style.css');
  }
});
