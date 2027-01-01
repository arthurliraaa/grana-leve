// Recebe o que a pessoa ditou para a Siri (app Atalhos do iPhone) e guarda na caixa de entrada dela. Quem chama se identifica com a chave
// do atalho, criada em Conexões. Publicar com --no-verify-jwt: a chave não é um token do Supabase. Regras em ../_shared/inbox.js.
import {createClient} from 'npm:@supabase/supabase-js@2.45.4';
import {handleShortcut, MAX_BODY} from '../_shared/inbox.js';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false}});
async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
  const {data, error} = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}

Deno.serve(async (req: Request): Promise<Response> => {
  const headers = {'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store'};
  try {
    if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return new Response('Texto longo demais. Diga um gasto por vez.', {status: 413, headers});
    const r = await handleShortcut({method: req.method, authorization: req.headers.get('authorization'), body: await req.text()}, call);
    return new Response(r.text, {status: r.status, headers});
  } catch (e) {
    console.error('inbox:', (e as Error).message);   // nunca o texto da pessoa
    return new Response('O Grana Leve não respondeu agora. Tente de novo daqui a pouco.', {status: 500, headers});
  }
});
