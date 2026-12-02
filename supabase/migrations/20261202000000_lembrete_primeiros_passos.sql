-- Lembrete por e-mail, UMA vez por pessoa, para quem criou a conta e não começou a usar o app:
--   • "comecar":  e-mail confirmado, conta com 3 dias ou mais e nenhum dado no app (lançamento, cartão, conta, meta…);
--   • "confirmar": o e-mail nunca foi confirmado (a pessoa não consegue entrar).
-- Rode no SQL Editor do Supabase (uma vez). Não apaga nem altera dados existentes e NÃO envia nada sozinho:
-- o envio só acontece quando alguém chama send_onboarding_nudges() ou agenda o cron (veja docs/lembrete-primeiros-passos.md).
-- Precisa de pg_net e da chave brevo_api_key no Vault (veja 20261013000000_aviso_novo_cadastro.sql) e da função
-- user_email (20261014000000_boas_vindas_google.sql); sem isso nada quebra: só não sai o e-mail e ninguém é marcado como avisado.

alter table public.profiles
  add column if not exists nudge_sent_at timestamptz,
  add column if not exists nudge_kind text check (nudge_kind in ('comecar', 'confirmar')),
  add column if not exists no_emails boolean not null default false;
comment on column public.profiles.nudge_sent_at is 'Quando saiu o lembrete de primeiros passos (um só por pessoa).';
comment on column public.profiles.no_emails is 'A pessoa pediu para não receber e-mails além dos da conta (confirmação, senha e segurança).';

-- Quem receberia o lembrete agora (use para conferir a lista antes de enviar).
create or replace function public.onboarding_nudge_candidates(p_days int default 3)
returns table (user_id uuid, email text, name text, kind text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text, p.name,
    case when u.email_confirmed_at is null then 'confirmar' else 'comecar' end,
    u.created_at
  from auth.users u
  join public.profiles p on p.id = u.id
  where p.nudge_sent_at is null and not p.no_emails and not p.blocked and p.role = 'user'
    and coalesce(u.email, '') <> ''
    and u.created_at <= now() - make_interval(days => greatest(coalesce(p_days, 3), 1))
    and (u.email_confirmed_at is null
         or not exists (select 1 from public.user_data d where d.user_id = u.id and d.collection <> 'settings'))
  order by u.created_at;
$$;

-- Envia o lembrete (no máximo p_limit por chamada, até 250) e marca quem recebeu. Devolve quantos pedidos de envio saíram.
create or replace function public.send_onboarding_nudges(p_limit int default 100, p_days int default 3) returns int
language plpgsql security definer set search_path = '' as $$
declare r record; v_sent int := 0; v_first text; v_hi text; v_subject text; v_text text;
begin
  for r in select * from public.onboarding_nudge_candidates(p_days) limit greatest(1, least(coalesce(p_limit, 100), 250)) loop
    v_first := split_part(coalesce(nullif(r.name, ''), ''), ' ', 1);
    v_hi := 'Olá' || case when v_first <> '' then ', ' || v_first else '' end || '!' || E'\n\n';
    if r.kind = 'confirmar' then
      v_subject := 'Falta só confirmar o seu e-mail no Grana Leve';
      v_text := v_hi ||
        'Você criou uma conta no Grana Leve, mas o e-mail ainda não foi confirmado, e sem isso não dá para entrar.' || E'\n\n' ||
        'Para resolver: abra https://grana-leve.vercel.app, toque em "Entrar", informe o e-mail e a senha e use "Reenviar o link de confirmação". O link novo chega em instantes (olhe também o Lixo Eletrônico ou Spam).' || E'\n\n' ||
        'Se algo não funcionar, responda este e-mail que a gente ajuda.' || E'\n\n';
    else
      v_subject := 'Seu Grana Leve está esperando por você';
      v_text := v_hi ||
        'Você criou sua conta no Grana Leve, mas ainda não anotou nada por lá. Dá para começar em 2 minutos: https://grana-leve.vercel.app' || E'\n\n' ||
        '1. Toque no botão + e anote o primeiro gasto (pode escrever do seu jeito, como "gastei 30 no mercado").' || E'\n' ||
        '2. Na tela Início, os "Primeiros passos" levam você pelo cadastro dos cartões e bancos e pelo seu salário.' || E'\n' ||
        '3. Pronto: o app mostra quanto sobra do mês depois de pagar as faturas.' || E'\n\n' ||
        'Funciona no celular e no computador, e dá para instalar como app. Se tiver alguma dificuldade, responda este e-mail que a gente ajuda.' || E'\n\n';
    end if;
    v_text := v_text || 'Este é o único lembrete que enviamos. Se preferir não receber e-mails nossos além dos da conta, é só responder pedindo.';
    if public.user_email(r.email, v_subject, v_text) then
      update public.profiles set nudge_sent_at = now(), nudge_kind = r.kind where id = r.user_id;
      v_sent := v_sent + 1;
    end if;
  end loop;
  return v_sent;
end;
$$;

-- Só quem roda no SQL Editor (ou o cron do banco) chama; o app e as pessoas logadas não.
revoke execute on function public.onboarding_nudge_candidates(int), public.send_onboarding_nudges(int, int) from public, anon, authenticated;
