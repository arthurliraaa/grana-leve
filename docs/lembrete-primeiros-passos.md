# Lembrete de primeiros passos (e-mail)

Um e-mail, **uma vez por pessoa**, para quem criou a conta e não começou a usar o Grana Leve:

| Situação | Lembrete | O que diz |
|---|---|---|
| E-mail confirmado, conta com 3 dias ou mais e **nenhum dado** no app (lançamento, cartão, conta, meta…) | `comecar` | Como começar em 2 minutos: botão +, "Primeiros passos" no Início. |
| E-mail **nunca confirmado** (a pessoa não consegue entrar) | `confirmar` | Como receber um link novo: Entrar → "Reenviar o link de confirmação". |

Não recebe: conta com menos de 3 dias, quem já usa o app, conta bloqueada, administração e quem pediu para não receber (`no_emails`).
Os dados de dentro do app (valores, lançamentos) **não são lidos**: a regra só olha se existe algum registro.

## Ligar (uma vez, no SQL Editor do Supabase)
Pré-requisitos: o e-mail do Brevo já funcionando (o mesmo do e-mail de boas-vindas: `pg_net` e o segredo `brevo_api_key`, veja
`supabase/migrations/20261013000000_aviso_novo_cadastro.sql`). Sem isso nada quebra: só não sai e-mail e ninguém é marcado como avisado.

1. **Rodar a migração** `supabase/migrations/20261202000000_lembrete_primeiros_passos.sql` (não envia nada).
2. **Conferir quem receberia** (só leitura):
   ```sql
   select email, name, kind, created_at from public.onboarding_nudge_candidates() order by created_at;
   ```
3. **Primeiro envio**, na mão (aqui saem os e-mails para as contas antigas; até 100 por chamada, repita se houver mais):
   ```sql
   select public.send_onboarding_nudges(100);
   ```
   Devolve quantos pedidos de envio saíram. O resultado de cada envio aparece no Brevo (Logs de transacional).
4. **Depois, automático** (a cada 3 meses: dia 1º de janeiro, abril, julho e outubro, às 11h de Brasília; opcional):
   ```sql
   create extension if not exists pg_cron;
   select cron.schedule('grana-leve-lembrete', '0 14 1 1,4,7,10 *', $$ select public.send_onboarding_nudges(250); $$);
   ```
   Cada pessoa continua recebendo uma vez só: o envio trimestral pega quem ainda não foi avisado.
   Para desligar: `select cron.unschedule('grana-leve-lembrete');`

## Quem pedir para não receber
Responderam o e-mail pedindo? Marque e a pessoa não recebe mais nada além dos e-mails da conta:
```sql
update public.profiles set no_emails = true where id = (select id from auth.users where email = 'pessoa@exemplo.com');
```

## Cuidados
- **Entrega:** o remetente `@gmail.com` mandado pelo Brevo costuma cair no spam (Hotmail/Outlook em especial). Veja `docs/email-entrega.md`; um domínio próprio melhora bastante.
- **Limite do Brevo:** plano gratuito, 300 e-mails por dia somando todos os e-mails (confirmação, boas-vindas, lembretes). Por isso o máximo de 250 por chamada.
- **Política de privacidade:** a Política de privacidade (na tela de cadastro e em Perfil) já cita este e-mail único (atualizado em 02/12/2026).
- **Só um lembrete:** `profiles.nudge_sent_at` guarda quando saiu; ninguém recebe duas vezes.
