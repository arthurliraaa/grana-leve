<div align="center">

<img src="icons/icon-512.png" width="112" alt="Logo do Grana Leve: uma folha">

# Grana Leve

**Controle do dinheiro sem trabalho e sem ansiedade:** escreva como se fala,<br>veja o mês de relance e saiba quanto sobra depois das faturas.

<p>
  <a href="https://grana-leve.vercel.app"><b>📲 Usar agora</b></a> ·
  <a href="docs/regras-financeiras.md">📐 Regras</a> ·
  <a href="docs/publicar.md">🚀 Publicar</a> ·
  <a href="SECURITY.md">🔒 Segurança</a>
</p>

<p>
  <img alt="PWA" src="https://img.shields.io/badge/PWA-0E6B5C?style=flat-square&logo=pwa&logoColor=white">
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-0E6B5C?style=flat-square&logo=javascript&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-0E6B5C?style=flat-square&logo=supabase&logoColor=white">
  <img alt="Vercel" src="https://img.shields.io/badge/Vercel-0E6B5C?style=flat-square&logo=vercel&logoColor=white">
</p>

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/telas/inicio.png" alt="Tela Início"><br><b>Início</b><br><sub>quanto sobra no mês</sub></td>
    <td align="center" width="25%"><img src="docs/telas/lancamentos.png" alt="Tela Extrato"><br><b>Extrato</b><br><sub>tudo o que entrou e saiu</sub></td>
    <td align="center" width="25%"><img src="docs/telas/cartoes.png" alt="Tela Cartões"><br><b>Cartões</b><br><sub>faturas a pagar</sub></td>
    <td align="center" width="25%"><img src="docs/telas/metas.png" alt="Tela Metas"><br><b>Metas</b><br><sub>quanto falta</sub></td>
  </tr>
</table>

<sub>Telas com dados de demonstração.</sub>

</div>

Aplicativo gratuito de controle financeiro pessoal para jovens e famílias. É um projeto de
Atividade Extensionista do curso de Engenharia de Software, que parte de uma pesquisa com 48
pessoas sobre hábitos financeiros. Funciona no celular e no computador e instala como app (PWA).

## Sumário

- [✨ O que o app faz](#-o-que-o-app-faz)
- [⚙️ Como funciona por dentro](#-como-funciona-por-dentro)
- [💻 Como rodar](#-como-rodar)
- [🧪 Testes](#-testes)
- [📁 Estrutura](#-estrutura)
- [🚀 Publicação e desempenho](#-publicação-e-desempenho)
- [🔒 Segurança e privacidade](#-segurança-e-privacidade)
- [♿ Acessibilidade](#-acessibilidade)
- [🗺️ Próximos passos](#-próximos-passos)

---

## ✨ O que o app faz

**Dia a dia**
- **Lançamento por mensagem**: “gastei 30 no mercado e 20 no uber”, “recebi 1.500 de salário
  ontem”. Um leitor baseado em regras (não é IA) monta os itens; nada é salvo sem a pessoa conferir
  e tocar em “Salvar”.
- **Início**: quanto tenho, quanto está livre para gastar, os gastos do mês dia a dia, os cartões, para
  onde foi o dinheiro, os próximos pagamentos (com botão de pagar), as últimas movimentações e as metas.
- **Relatórios**: os números do mês, ganhos e gastos mês a mês (inclusive futuro, com previsão), gastos
  por categoria (rosca, pizza ou blocos, com “Tudo” ou “Somente meus gastos”), faturas, crédito ×
  débito, comparação com o mês anterior e parcelas em andamento.
- **Extrato**: lista, calendário e visão do ano, busca e filtros, exportação em CSV,
  compras parceladas (até 24x), contas fixas (luz, aluguel, assinaturas) e previsões de entrada.
  Devoluções de uma mesma pessoa ficam numa caixa que abre e fecha.
- **Salário líquido**: ao colocar um salário fixo (Previstas, simulador ou ganho), uma calculadora estima o
  líquido conforme o jeito de trabalhar (CLT, servidor, MEI, autônomo, PJ, estágio), com 13º salário e férias (estimativas à parte), ganhos extras
  (auxílio home office, ajuda de custo, bonificação…) e descontos por tipo (vale-transporte, plano de saúde,
  pensão…, em R$ ou %) e horas extras de 50% e 100% com o repouso. Só o salário
  e os descontos fixos valem todo mês; extras e descontos que variam entram só no mês. É estimativa, com as
  tabelas de 2026. **Mais de um emprego**: cada um tem nome, regime, descontos e ganhos próprios, e o líquido fixo de
  todos é somado (“Usar o total dos empregos”). Cada emprego é calculado à parte, como cada empresa desconta; o teto do
  INSS somando todos e o acerto do imposto de renda na declaração não são recalculados.
- **Tire suas dúvidas**: um balão no cantinho de todas as telas (inclusive antes do login), com dicas da tela em que você
  está, e tira dúvidas sobre o que o app faz entendendo o sentido da pergunta (sem enviar nada para fora). O “×” esconde o balão
  e, em Perfil, dá para mostrá-lo de novo. **Novidades** de cada atualização aparecem uma vez na primeira abertura,
  no Início e na página inicial.
- **Avisos no celular** (opcional, com conta online): aviso quando o salário deveria cair e um dia antes de vencer fatura ou conta
  fixa, sem valores. Precisa ligar o envio no Supabase uma vez: [`docs/avisos-push.md`](docs/avisos-push.md).
- **Lembrete de primeiros passos** (e-mail, uma vez por pessoa): quem criou a conta e não começou a usar (ou não confirmou o e-mail) recebe um único lembrete. Nada sai sozinho: a lista é conferida e o envio é ligado por quem administra o projeto: [`docs/lembrete-primeiros-passos.md`](docs/lembrete-primeiros-passos.md).
- **Quanto posso gastar por dia**: no Início, o que sobra nas contas depois do que vence antes do salário, dividido pelos
  dias que faltam. Com o app instalado, o atalho **Anotar gasto** no ícone vai direto ao lançamento.
- **Conferir fatura**: em cada cartão, compare com o banco digitando o total (com marcas do que já achou) ou escolhendo a
  fatura em PDF, OFX ou CSV: o app mostra o que falta, o que está a mais e o que tem outro valor.
- **Importar extrato**: lê um OFX (conta ou cartão), um CSV ou, de forma aproximada, um PDF de fatura ou extrato, tudo neste aparelho (o OFX ou o CSV gerado no banco é o mais preciso), mostra os lançamentos com
  categoria sugerida e marca o que já existe, e grava na conta ou no cartão escolhido. Dá para desfazer a importação.
- **Meu salário**: o líquido calculado vira uma previsão que se repete todo mês (uma por emprego), no dia escolhido (por exemplo, o 5º dia
  útil ou todo dia 15). Quando a data chega, o app pergunta “já caiu?” para confirmar os valores do mês, com
  sobreaviso, extras e descontos como a parte usada do plano de saúde, e guarda a evolução e os reajustes.
- **Simular** (guia no Extrato): “se eu comprar, financiar ou assumir isso, como ficam as minhas
  contas?”. Compra à vista, no cartão (com fechamento e vencimento), com o dinheiro de uma meta, ganho,
  empréstimo e gasto fixo; mostra o saldo mês a mês (considera o salário de costume) e permite “Registrar
  de verdade”. Usar dinheiro de uma meta para outra coisa mostra um aviso de cuidado.
- **Contas e cartões**: saldo por conta, transferências, cartão com limite, fechamento e
  vencimento, fatura montada sozinha, pagamento parcial ou adiantado, relatório por cartão (em PDF)
  e vale-alimentação. O resumo se lê como uma conta: *nas contas − faturas a pagar = sobra*.
- **Orçamento**: quanto gastar por categoria em cada mês (meses passados ficam travados), aviso
  em popup ao chegar numa porcentagem escolhida do limite (padrão 90%) e gráfico da evolução do mês.
- **Conselhos**: ideias gentis feitas pelos seus próprios gastos (o que passou do limite, está acima do
  costume, quanto dá para guardar). Regras simples no aparelho, sem IA e sem enviar dados; não é
  recomendação de investimento.
- **Metas**: com ou sem valor alvo e com ou sem prazo, onde o dinheiro está (poupança, CDB, LCI/LCA,
  Tesouro…), taxa atualizada pelo Banco Central (CDI, Selic e IPCA) e previsões em juros compostos.
  Retirar dinheiro diz se foi para o objetivo ou para outra coisa (com aviso e conselho até repor).
- **Compromissos**: o que você deve e o que te devem, com cobrança por mensagem pronta (ou em PDF), Pix e
  cobrança compartilhada entre duas contas.

**Total × realmente meu.** Quando uma compra é paga para outra pessoa, ou dividida, o dinheiro sai
do cartão ou da conta, mas só a sua parte é gasto seu. O app mostra sempre as duas versões (resumo,
cartões do Início, tabela por banco, gráficos, lista e “Contas e cartões”). “Seu” numa fatura é a
sua parte dela, limitada ao que ainda falta pagar.

**Sem gravar em dobro.** Se a internet estiver lenta e você tocar várias vezes em “Salvar”, só a primeira vale: enquanto uma
gravação está em andamento o botão mostra “Salvando…” e os toques repetidos são ignorados.

**Para quem está começando**: tutorial de primeiro uso (pode ser pulado ou revisto), guia “Como
usar”, botão “Ajuda e sugestões” e modo claro/escuro (a troca de tema se espalha a partir do botão). Uma tela de carregamento rápida, com o Grana pulando,
aparece ao abrir o app e ao entrar na conta (quem pede “reduzir movimento” não a vê). Os dados podem ser exportados em backup e a
conta pode ser apagada pelo próprio app.

## ⚙️ Como funciona por dentro

- **JavaScript puro (módulos ES), sem framework e sem etapa de build no desenvolvimento.** As regras
  de dinheiro, datas, faturas e saldos ficam em `js/domain/` (sem tela, testáveis no Node); a
  interface em `js/ui/`; a persistência em `js/data/`.
- **Dois modos de armazenamento**: nuvem (Supabase: login, sincronização entre aparelhos) e local
  (`localStorage`, usado em desenvolvimento e nos testes com `granaleve_backend=local`). A camada
  `Store` esconde a diferença.
- **Dinheiro em centavos**, com arredondamento centralizado em `js/domain/money.js`.
- **Service worker** “rede primeiro”: com internet pega sempre a versão nova; sem internet o app
  abre com a última cópia. Com conta na nuvem, o que for anotado sem internet entra numa fila no
  aparelho e é enviado quando a conexão volta (`js/data/outbox.js`).

## 💻 Como rodar

Precisa do Node.js 20 ou mais novo.

```bash
npm install
npm run dev        # http://localhost:5500, arquivos como estão (sem build)
npm run build      # gera dist/ (o que vai para o ar)
npm run preview    # serve dist/ em http://localhost:5501
```

O app usa módulos ES; abrir o `index.html` direto do disco não funciona.

## 🧪 Testes

```bash
npm run lint       # ESLint
npm run types      # checagem de tipos (TypeScript só confere, o código segue JavaScript) em js/domain
npm test           # regras (dinheiro, datas, faturas, saldos, parser, build): node:test
npm run test:e2e   # o app inteiro no Chrome (puppeteer-core), 4 arquivos ao mesmo tempo (~2,5 min);
                   # relógio fixo em 17/11/2026; E2E_JOBS=1 (um por vez) e E2E_REALDATE=1 (data de hoje)
npm run test:db    # migrações e regras de acesso do banco, num Postgres local (podman)
npm run check      # lint + tipos + testes de regras
E2E_ROOT=dist node tests/e2e/run.js 01 04   # testes no navegador contra a versão publicada
```

O GitHub Actions roda lint, testes de regras, do banco e do navegador a cada push, mais um teste
de fumaça contra o `dist/` e a auditoria das dependências (`.github/workflows/verificacao.yml`).

## 📁 Estrutura

```
index.html            telas (apresentação, login, app) e ícones SVG
css/                  estilos: style.css só importa; base.css (antigo, em camada), frame.css (cores,
                      menu e peças comuns) e um arquivo por parte do app
js/app.js             ponto de entrada (js/ui/app.js liga tudo)
js/domain/            regras puras: dinheiro, datas, lançamentos, parcelas, cartões e faturas,
                      contas, planejamento, metas, investimentos, a receber, parser…
js/data/              Store (local/nuvem), Supabase, sessão e preferências, backup e migrações
js/ui/                uma área por arquivo (Início, Extrato, Cartões, Planejar, chat,
                      perfil, tutorial, painel adm…); shell.js liga a navegação e os eventos.
                      Início: home-tab.js + home-cards.js; Relatórios: dash-data/dash-charts/dash-details; Conselhos: advice-tab.js;
                      Simular: simulator.js; Salário: salary-calc.js (calculadora) e salary-plan.js (previsão);
                      Grana: mascot.js (cantinho), mascot-art.js (desenho), mascot-chat.js (conversa);
                      splash.js (carregamento) e busy.js (trava de toque repetido)
supabase/             migrações, testes das regras de acesso e modelos de e-mail
tools/                build (esbuild) e atualização do service worker
tests/unit/ e2e/      testes das regras e do navegador
docs/                 regras financeiras e passo a passo de publicação
materiais-divulgacao/ posts, imagens, vídeos e os scripts que os geram (fora do site publicado)
```

## 🚀 Publicação e desempenho

O site é publicado no **Vercel** a cada push na `main`. O `vercel.json` manda rodar `npm run build`
e publicar `dist/`. O build (`tools/build.js`) junta os mais de 60 módulos em um JavaScript principal e **um** CSS
minificados, com o hash no nome (cache longo e imutável); o `index.html` nunca fica em cache. O que quase
ninguém abre ao entrar (Administração, Simular, Importar extrato, a parte do salário e a conversa com o Grana) vira arquivos próprios
(`dist/js/chunks/`, carregados por `import()` na primeira vez: `withPart` em `js/ui/shell.js`), o que tira
cerca de 17% do JavaScript da abertura. A tela inicial passou de 75 para cerca de 13 requisições. O código-fonte não muda: o que roda no
desenvolvimento e nos testes é o mesmo, só empacotado. As fontes (Outfit e IBM Plex Sans, só latin) ficam em
`fonts/` (sem Google Fonts: mais rápido, funciona offline e não envia o IP a terceiros) e o gerador de PDF (jsPDF)
só é baixado do CDN, com verificação de integridade, na primeira vez que se pede um PDF (ou em silêncio, quando o app
fica parado com internet). Detalhes e a configuração do Supabase estão
em [`docs/publicar.md`](docs/publicar.md).

## 🔒 Segurança e privacidade

O que já está implementado:

- **Banco**: Row Level Security em todas as tabelas (cada pessoa só enxerga o que é dela), funções
  `SECURITY DEFINER` para o que precisa de privilégio, limite de registros por conta e limite diário
  de mensagens de ajuda. As regras têm testes (`supabase/tests/rls.test.sql`).
- **Chaves**: no código vai só a chave pública (`anon`), que sozinha não lê nada. A `service_role` e
  a chave de e-mail (Brevo) ficam fora do repositório (Vault do Supabase).
- **Login**: e-mail com confirmação, Google por OAuth com PKCE, links de e-mail que expiram,
  captcha (Cloudflare Turnstile) no cadastro e na recuperação de senha, regras de senha e recusa de
  senhas vazadas quando o Supabase as detecta, aviso por e-mail quando a senha ou o e-mail mudam.
- **Navegador**: Content Security Policy restrita, `frame-ancestors 'none'`, HSTS, `nosniff`,
  `Referrer-Policy: no-referrer`, `Permissions-Policy` sem câmera, microfone e localização,
  Subresource Integrity no jsPDF, todo texto digitado escapado e CSV protegido contra injeção de
  fórmulas.
- **Privacidade (LGPD)**: termos e política dentro do app, aceite registrado (versão e data), a
  pesquisa acadêmica é opcional e separada, exportação dos dados e exclusão da conta pelo app.
- **Processo**: dependências com versão exata, `npm audit` sem vulnerabilidades, verificação
  automática a cada push.

O que considero importante cuidar (checklist do responsável pelo projeto):

1. **Backup e disponibilidade do banco**: projetos gratuitos do Supabase podem ser pausados por
   inatividade e não têm backup diário garantido. Confirmar o plano e, se ficar no gratuito, exportar
   o banco de tempos em tempos.
2. **Proteção contra senhas vazadas** e **MFA** para a conta de administrador (confirmar no painel
   do Supabase o que o plano permite). Revisar quem tem o papel de admin (`docs/tornar-admin.sql`).
3. **E-mail**: o remetente é um Gmail; um domínio próprio com SPF, DKIM e DMARC melhora a entrega e
   dificulta que alguém se passe pelo Grana Leve.
4. **Segredos**: nunca colocar chaves no repositório nem em mensagens; se uma chave aparecer em
   algum lugar, trocá-la na hora (já aconteceu uma vez e foi trocada).
5. **Atualizações**: o Dependabot (`.github/dependabot.yml`) abre pull requests semanais; revisar e
   aceitar, rodando os testes.
6. **Contas de teste e divulgação**: usar contas de demonstração nas imagens e nunca dados reais.

Limitações conhecidas: sem conta na nuvem os dados ficam só no navegador (quem usa o aparelho pode
vê-los); Siri e Telegram precisam ser ativados no servidor (`docs/conexoes.md`); Open Finance e
WhatsApp estão só com a interface pronta.

Para **relatar uma vulnerabilidade**, veja [`SECURITY.md`](SECURITY.md).

## ♿ Acessibilidade

- Contraste dentro do WCAG 2.1 AA nos dois temas; alvos de toque de 44 px no celular.
- Abas e menus com `role` correto e teclado (setas, Home, End, Esc); popups deixam o resto da
  página inerte e devolvem o foco; erros de formulário são anunciados.
- Gráficos têm tabela equivalente e dicas por mouse, teclado e toque.
- `tests/e2e/08-acessibilidade.e2e.js` roda o axe-core em todas as telas e popups, nos dois
  temas.

## 🗺️ Próximos passos

- Ativar no servidor as anotações pela Siri e pelo Telegram: passo a passo em `docs/conexoes.md`.
- Open Finance (via agregador) e WhatsApp (API da Meta): a interface já está na aba Conexões;
  falta o servidor.
- Domínio próprio e e-mail com domínio próprio.
