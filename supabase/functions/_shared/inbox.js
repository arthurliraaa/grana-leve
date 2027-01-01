// Regras das duas portas de entrada das anotações (Siri e Telegram), sem depender do Deno nem do Supabase: recebem a requisição já lida e
// uma função call(nome, parâmetros) que chama o banco. Testadas em tests/unit/inbox-server.test.js. Passo a passo em docs/conexoes.md.
export const MAX_BODY = 4000;   // bytes: uma frase cabe com folga

export async function sha256(text){
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
// Comparação que não revela, pelo tempo, quantos caracteres do segredo estão certos.
export function sameSecret(a, b){
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

// Atalho do iPhone: Authorization: Bearer <chave>, corpo {"texto": "gastei 30 no mercado"} (ou o texto puro). A resposta é uma frase: a Siri lê.
export async function handleShortcut({method, authorization, body}, call){
  if (method !== 'POST') return {status: 405, text: 'Use POST.'};
  const key = String(authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!/^gl_[0-9a-f]{64}$/.test(key)) return {status: 401, text: 'A chave do atalho está faltando ou incompleta. Copie de novo em Conexões, no Grana Leve.'};
  if (String(body || '').length > MAX_BODY) return {status: 413, text: 'Texto longo demais. Diga um gasto por vez.'};
  let text = String(body || '');
  if (/^\s*\{/.test(text)) try { const d = JSON.parse(text); text = typeof d.texto === 'string' ? d.texto : ''; } catch { text = ''; }
  const r = await call('inbox_add_by_key', {p_hash: await sha256(key), p_text: text});
  if (r === 'ok') return {status: 200, text: 'Anotado. Confira no Grana Leve.'};
  if (r === 'empty') return {status: 422, text: 'Não ouvi nada. Tente de novo.'};
  if (r === 'limit') return {status: 429, text: 'Muitas anotações esperando. Abra o Grana Leve e confira antes de mandar mais.'};
  return {status: 401, text: 'Esta chave não vale mais. Crie outra em Conexões, no Grana Leve.'};
}

const HELP = 'Me mande o gasto do seu jeito, como “gastei 30 no mercado”. Ele fica esperando no Grana Leve até você conferir. Para desligar, mande /desligar.';
const NOT_LINKED = 'Esta conversa ainda não está ligada a uma conta. No Grana Leve, abra Mais, Conexões, e toque em “Ligar o Telegram”.';
// Mensagem do Telegram → texto da resposta (null = não responder). Só conversa particular: em grupo, outras pessoas leriam.
export async function handleTelegram(update, call){
  const m = update && update.message;
  if (!m || !m.chat || m.chat.type !== 'private' || !Number.isSafeInteger(m.chat.id)) return null;
  const chat = m.chat.id, text = typeof m.text === 'string' ? m.text.trim() : '';
  if (!text) return 'Por enquanto eu só leio texto. Dica: o microfone do teclado escreve o que você fala.';
  const start = /^\/start(?:@\w+)?(?:\s+([0-9a-f]{32}))?\s*$/i.exec(text);
  if (start){
    if (!start[1]) return NOT_LINKED;
    return (await call('telegram_link', {p_hash: await sha256(start[1].toLowerCase()), p_chat: chat})) ? 'Pronto, sua conta está ligada. ' + HELP
      : 'Este link já foi usado ou passou de 10 minutos. Peça outro em Conexões, no Grana Leve.';
  }
  if (/^\/(desligar|stop)(@\w+)?$/i.test(text)) return (await call('telegram_unlink_chat', {p_chat: chat})) ? 'Desliguei. Nada do que você escrever aqui vai para o Grana Leve.' : NOT_LINKED;
  if (text[0] === '/') return HELP;
  const r = await call('inbox_add_by_chat', {p_chat: chat, p_text: text});
  return r === 'ok' ? 'Anotado. Confira no Grana Leve.' : r === 'limit' ? 'Muitas anotações esperando. Abra o Grana Leve e confira antes de mandar mais.' : NOT_LINKED;
}
