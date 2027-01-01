// Projeto Supabase (Fase 2). A chave anon é pública por natureza: sozinha ela não lê os dados de
// ninguém, quem protege tudo são as regras do banco (Row Level Security em supabase/migrations).
// A chave service_role NUNCA vai para este arquivo.
export var SUPABASE_URL = 'https://aapixkwfdktevqpopmnv.supabase.co';
export var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFhcGl4a3dmZGt0ZXZxcG9wbW52Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE1MzA5NTcsImV4cCI6MjEwNzEwNjk1N30.FVJgNMnuj1EYKbUOTsBo4GxEVwqy-UHMskwQ2ivCnVw';
// Para desenvolver e testar sem servidor: localStorage.setItem('granaleve_backend', 'local').
export var BACKEND_OVERRIDE_KEY = 'granaleve_backend';
// Avisos no celular (Web Push): chave PÚBLICA do par VAPID (a privada fica só nos segredos do Supabase). Vazia = o app não oferece avisos.
// Como gerar e ligar tudo: docs/avisos-push.md.
export var VAPID_PUBLIC_KEY = 'BPWNFwArxjHGp6uOzr6Uy_vKgNvM42XOQEGbdwO04WjXD0eyfgy_RRYJtMDfs6JPUoXVaCPYsUCfNfs67gdWEkg';
// E-mail de contato do projeto: dúvidas, sugestões e pedidos sobre dados pessoais (LGPD).
// Use um e-mail do projeto (não precisa ser o pessoal); ele aparece na Política de privacidade.
export var CONTACT_EMAIL = 'contato.granaleve@gmail.com';
// Links de e-mail (confirmar cadastro, nova senha, troca de e-mail). Deve bater com o painel do
// Supabase: Authentication → Sign In / Providers → Email → "Email OTP expiration" (3600 s = 1 hora).
// Entre dois pedidos para o mesmo e-mail o Supabase exige um intervalo (60 s por padrão).
export var EMAIL_LINK_HOURS = 1;
export var EMAIL_RESEND_SECONDS = 60;
// Captcha do cadastro e do "Esqueci minha senha" (Cloudflare Turnstile). A site key é pública;
// a secret key vai só no painel do Supabase (Authentication → Attack Protection). Vazio: sem captcha.
export var TURNSTILE_SITE_KEY = '0x4AAAAAAFTUDrhUpC3oUudH';
// Conexões (docs/conexoes.md). TELEGRAM_BOT: nome do robô, sem @. SHORTCUT_URL: link do iCloud do atalho “Anotar gasto” pronto.
// Vazios: o Telegram não é oferecido e o passo a passo da Siri ensina a montar o atalho à mão. Nenhum dos dois é segredo.
export var TELEGRAM_BOT = '';
export var SHORTCUT_URL = '';
