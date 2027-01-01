// Robô do Telegram: o Telegram chama esta função a cada mensagem (webhook) e a resposta vai no próprio retorno, por isso o token do robô não
// fica aqui. O segredo TELEGRAM_WEBHOOK_SECRET prova que quem chama é o Telegram. Publicar com --no-verify-jwt. Regras em ../_shared/inbox.js.
import {createClient} from 'npm:@supabase/supabase-js@2.45.4';
import {handleTelegram, sameSecret} from '../_shared/inbox.js';

const SECRET = Deno.env.get('TELEGRAM_WEBHOOK_SECRET') ?? '';
if (SECRET.length < 24) throw new Error('Falta o segredo TELEGRAM_WEBHOOK_SECRET (24 letras ou mais).');
const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false}});
async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
  const {data, error} = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST' || !sameSecret(req.headers.get('x-telegram-bot-api-secret-token') ?? '', SECRET)) return new Response('Não autorizado.', {status: 401});
  let chat: number | null = null, text: string | null = null;
  try {
    const update = await req.json();
    chat = update?.message?.chat?.id ?? null;
    text = await handleTelegram(update, call);
  } catch (e) {
    console.error('telegram:', (e as Error).message);   // nunca o texto da pessoa
    text = 'O Grana Leve não respondeu agora. Mande de novo daqui a pouco.';
  }
  // Sempre 200: com outro código o Telegram repetiria a mensagem e a anotação sairia duas vezes.
  if (chat === null || text === null) return new Response(null, {status: 200});
  return new Response(JSON.stringify({method: 'sendMessage', chat_id: chat, text}), {headers: {'content-type': 'application/json'}});
});
