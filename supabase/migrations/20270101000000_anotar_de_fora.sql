-- Anotar de fora do app: o que a pessoa dita para a Siri (Atalhos do iPhone) ou manda para o robô do Telegram vira uma anotação em texto, que
-- espera na caixa de entrada até ela conferir no app. Nada vira lançamento sozinho.
--   * inbox_notes: as anotações. A pessoa só lê e apaga as próprias; quem grava é o servidor.
--   * inbox_keys: a chave do atalho da Siri (uma por pessoa). Fica guardado só o resumo (sha256): a chave aparece uma vez, na hora de criar.
--   * telegram_links: qual conversa do Telegram é de qual conta. telegram_codes: código de uso único, vale 10 minutos, para ligar as duas.
-- As Edge Functions inbox e telegram (supabase/functions) chamam as funções inbox_* de serviço. Passo a passo em docs/conexoes.md.

create table if not exists public.inbox_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('siri', 'telegram')),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
comment on table public.inbox_notes is 'Anotações que chegaram de fora do app, à espera de conferência. Leitura e exclusão só pela própria pessoa.';
create index if not exists inbox_notes_user on public.inbox_notes (user_id, created_at);
alter table public.inbox_notes enable row level security;
drop policy if exists inbox_notes_select on public.inbox_notes;
create policy inbox_notes_select on public.inbox_notes for select to authenticated using (user_id = auth.uid() and public.is_active());
drop policy if exists inbox_notes_delete on public.inbox_notes;
create policy inbox_notes_delete on public.inbox_notes for delete to authenticated using (user_id = auth.uid() and public.is_active());
revoke all on public.inbox_notes from anon;
revoke insert, update, truncate on public.inbox_notes from authenticated;

create table if not exists public.inbox_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create table if not exists public.telegram_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chat_id bigint not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.telegram_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null
);
-- Sem política nenhuma: pelo app, só as funções abaixo mexem nelas.
alter table public.inbox_keys enable row level security;
alter table public.telegram_links enable row level security;
alter table public.telegram_codes enable row level security;
revoke all on public.inbox_keys, public.telegram_links, public.telegram_codes from anon, authenticated;

-- ---------- Usadas pelo app (pessoa logada) ----------
create or replace function public.inbox_hash(p_value text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(p_value, 'UTF8')), 'hex') $$;
revoke execute on function public.inbox_hash(text) from public, anon, authenticated;

-- O que está ligado. O app também usa esta função para saber se o servidor já tem a novidade.
create or replace function public.inbox_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'siri', (select created_at from public.inbox_keys where user_id = auth.uid()),
    'siri_used', (select last_used_at from public.inbox_keys where user_id = auth.uid()),
    'telegram', (select created_at from public.telegram_links where user_id = auth.uid()));
$$;

-- Cria a chave do atalho. Criar outra desliga a anterior.
create or replace function public.inbox_key_create() returns text
language plpgsql security definer set search_path = '' as $$
declare k text := 'gl_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.is_active() then raise exception 'Entre na sua conta para criar a chave.' using errcode = '42501'; end if;
  insert into public.inbox_keys (user_id, key_hash) values (auth.uid(), public.inbox_hash(k))
    on conflict (user_id) do update set key_hash = excluded.key_hash, created_at = now(), last_used_at = null;
  return k;
end;
$$;
create or replace function public.inbox_key_revoke() returns void
language sql security definer set search_path = '' as $$ delete from public.inbox_keys where user_id = auth.uid() $$;

create or replace function public.telegram_code_create() returns text
language plpgsql security definer set search_path = '' as $$
declare c text := replace(gen_random_uuid()::text, '-', '');
begin
  if not public.is_active() then raise exception 'Entre na sua conta para ligar o Telegram.' using errcode = '42501'; end if;
  insert into public.telegram_codes (user_id, code_hash, expires_at) values (auth.uid(), public.inbox_hash(c), now() + interval '10 minutes')
    on conflict (user_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at;
  return c;
end;
$$;
create or replace function public.telegram_unlink() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.telegram_links where user_id = auth.uid();
  delete from public.telegram_codes where user_id = auth.uid();
end;
$$;

-- ---------- Usadas só pelas Edge Functions (chave de serviço) ----------
-- Guarda a anotação. 'ok', 'invalid' (conta bloqueada ou que não existe) ou 'limit' (60 por hora ou 200 esperando).
create or replace function public.inbox_store(p_user uuid, p_source text, p_text text) returns text
language plpgsql security definer set search_path = '' as $$
declare txt text := left(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), 500);
begin
  if txt = '' then return 'empty'; end if;
  perform 1 from public.profiles where id = p_user and not blocked for update;   -- uma por vez, para o limite valer
  if not found then return 'invalid'; end if;
  delete from public.inbox_notes where user_id = p_user and created_at < now() - interval '60 days';
  if (select count(*) >= 200 or count(*) filter (where created_at > now() - interval '1 hour') >= 60 from public.inbox_notes where user_id = p_user) then return 'limit'; end if;
  insert into public.inbox_notes (user_id, source, body) values (p_user, p_source, txt);
  return 'ok';
end;
$$;
-- Limpeza diária (agendada em docs/conexoes.md): a política de privacidade promete no máximo 60 dias.
create or replace function public.inbox_cleanup() returns void
language sql security definer set search_path = '' as $$
  delete from public.inbox_notes where created_at < now() - interval '60 days';
  delete from public.telegram_codes where expires_at < now();
$$;
create or replace function public.inbox_add_by_key(p_hash text, p_text text) returns text
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  update public.inbox_keys set last_used_at = now() where key_hash = p_hash returning user_id into who;
  if who is null then return 'invalid'; end if;
  return public.inbox_store(who, 'siri', p_text);
end;
$$;
create or replace function public.inbox_add_by_chat(p_chat bigint, p_text text) returns text
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  select user_id into who from public.telegram_links where chat_id = p_chat;
  if who is null then return 'invalid'; end if;
  return public.inbox_store(who, 'telegram', p_text);
end;
$$;
-- Liga a conversa à conta dona do código (uso único). Uma conversa por conta e uma conta por conversa.
create or replace function public.telegram_link(p_hash text, p_chat bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  delete from public.telegram_codes where expires_at < now();
  delete from public.telegram_codes where code_hash = p_hash returning user_id into who;
  if who is null then return false; end if;
  delete from public.telegram_links where chat_id = p_chat or user_id = who;
  insert into public.telegram_links (user_id, chat_id) values (who, p_chat);
  return true;
end;
$$;
create or replace function public.telegram_unlink_chat(p_chat bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.telegram_links where chat_id = p_chat;
  return found;
end;
$$;

revoke execute on function public.inbox_status(), public.inbox_key_create(), public.inbox_key_revoke(), public.telegram_code_create(), public.telegram_unlink() from public, anon;
grant execute on function public.inbox_status(), public.inbox_key_create(), public.inbox_key_revoke(), public.telegram_code_create(), public.telegram_unlink() to authenticated;
revoke execute on function public.inbox_cleanup(), public.inbox_store(uuid, text, text), public.inbox_add_by_key(text, text), public.inbox_add_by_chat(bigint, text), public.telegram_link(text, bigint), public.telegram_unlink_chat(bigint) from public, anon, authenticated;
grant execute on function public.inbox_add_by_key(text, text), public.inbox_add_by_chat(bigint, text), public.telegram_link(text, bigint), public.telegram_unlink_chat(bigint) to service_role;
