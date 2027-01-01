/*
 * O que chegou pelo "Compartilhar" do celular (arquivo do banco ou texto). Quem recebe é o service worker (sw.js), que guarda
 * só neste aparelho; aqui o app lê uma vez e apaga. O que ficou esquecido por mais de uma hora é apagado sem abrir.
 */
var CACHE = 'grana-leve-share', MAX_AGE = 3600000;   // mesmo nome em sw.js

export async function clearShare(){ try { await caches.delete(CACHE); } catch(e){ /* navegador sem caches: não há o que apagar */ } }

// {text, file} ou null. file é um File, com o nome original.
export async function takeShare(now){
  try {
    if (!(await caches.has(CACHE))) return null;
    var c = await caches.open(CACHE), info = await c.match('compartilhado/info'), body = await c.match('compartilhado/arquivo');
    var d = info ? await info.json() : null, blob = d && d.name && body ? await body.blob() : null;
    await clearShare();
    if (!d || (now || Date.now()) - Number(d.at) > MAX_AGE) return null;
    return {text: String(d.text || ''), file: blob ? new File([blob], d.name, {type: blob.type}) : null};
  } catch(e){ await clearShare(); return null; }
}
