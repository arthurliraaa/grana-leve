# Ativar a Siri e o Telegram

O código está pronto, mas **nada disto está ligado**. Enquanto os passos não forem feitos, a tela Conexões mostra os dois como
“Em breve”. Compartilhar, anotar sem internet e vencimentos na agenda não precisam de nada daqui: funcionam ao publicar o app.

## 1. Banco (vale para os dois)
Rodar `supabase/migrations/20270101000000_anotar_de_fora.sql` no SQL Editor do Supabase. Só cria tabelas e funções novas; não mexe nas
que existem. Testada com `npm run test:db`.

Agendar a limpeza diária (SQL Editor, com a extensão `pg_cron`). Não pular: a política de privacidade diz que o que ninguém confere some em 60 dias.
```sql
create extension if not exists pg_cron;
select cron.schedule('grana-leve-anotacoes', '30 4 * * *', $$ select public.inbox_cleanup(); $$);
```

Depois deste passo a Siri já aparece para ligar: publique a função do passo 2 **antes** de rodar a migração.

## 2. Siri (app Atalhos do iPhone)
1. Publicar a função: `supabase functions deploy inbox --no-verify-jwt` (quem protege é a chave de cada pessoa).
2. Opcional, para a pessoa não montar o atalho à mão: num iPhone, montar o atalho seguindo a janela “Anotar pela Siri”, trocar a chave por
   uma **pergunta ao importar**, compartilhar por link do iCloud e colar o link em `SHORTCUT_URL` (`js/config.js`).
   **Nunca compartilhar o atalho com a sua chave dentro.**

Teste sem iPhone (a chave aparece ao tocar em “Ligar”):
```
curl -X POST https://<projeto>.supabase.co/functions/v1/inbox -H "Authorization: Bearer gl_..." \
  -H "content-type: application/json" -d '{"texto":"gastei 30 no mercado"}'
```
Resposta esperada: `Anotado. Confira no Grana Leve.`, e o aviso no Início ao abrir o app.

## 3. Telegram
1. No Telegram, falar com o `@BotFather`, mandar `/newbot` e guardar o **token** (é senha: não vai para o código nem para o git).
   Em `/setjoingroups`, escolher **Disable**: o robô só responde conversa particular.
2. Criar o segredo que prova que a chamada vem do Telegram: `openssl rand -hex 24`
3. `supabase secrets set TELEGRAM_WEBHOOK_SECRET=<segredo>` e `supabase functions deploy telegram --no-verify-jwt`
4. Avisar o Telegram do endereço (uma vez; é o único lugar que usa o token):
```
curl https://api.telegram.org/bot<TOKEN>/setWebhook -d url=https://<projeto>.supabase.co/functions/v1/telegram \
  -d secret_token=<segredo> -d 'allowed_updates=["message"]'
```
5. Pôr o nome do robô, sem @, em `TELEGRAM_BOT` (`js/config.js`), rodar `npm run sw:update` e publicar.

## Como fica protegido
- A chave do atalho e o código do Telegram só servem para **deixar** anotações: com eles ninguém lê nada. O banco guarda só o resumo deles.
- O código do Telegram vale 10 minutos e uma vez. Cada conta tem uma chave e uma conversa; ligar de novo troca a anterior.
- Limites: 500 letras por anotação, 60 por hora, 200 esperando. O que ninguém confere some em 60 dias.
- Nada vira lançamento sem a pessoa conferir, e as funções não registram o texto das anotações.
- Para desligar tudo de uma vez: apagar as funções `inbox` e `telegram` no painel do Supabase.
