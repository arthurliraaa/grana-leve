/*
 * Novidades do app, mostradas UMA vez a quem já usa, na primeira abertura depois de uma atualização (js/ui/whats-new.js).
 * Como atualizar: ao entregar algo que a pessoa vai notar, acrescente uma entrada NOVA no TOPO de CHANGELOG, com um id de data
 * ('AAAA-MM-DD') maior que o da anterior. Escreva para quem usa, em português simples: o que mudou e como isso ajuda.
 * item.go (opcional) = tela para onde o botão “Ver” leva (nome aceito por showTab: 'lancamentos', 'simular', 'dashboard', 'perfil'…).
 */
export var CHANGELOG = [
  {id: '2027-01-03', title: 'Lance vários de uma vez', items: [
    {title: 'A janela continua aberta', go: 'lancamentos', text: 'Depois de salvar, ela volta limpa para o próximo lançamento, com a mesma data e forma de pagamento. Errou? Toque em Desfazer ali mesmo. Terminou? Toque em Concluir.'}
  ]},
  {id: '2027-01-02', title: 'Digite o valor como no app do banco', items: [
    {title: 'Os números entram pelos centavos', go: 'lancamentos', text: 'Nos campos de dinheiro, digite só os números: 1250 vira 12,50 e 5000 vira 50,00. Não precisa mais da vírgula, e apagar tira o último número.'}
  ]},
  {id: '2027-01-01', title: 'O Grana Leve está de cara nova', items: [
    {title: 'Visual novo, com tudo que já tinha', go: 'dashboard', text: 'No celular, a barra de baixo tem Início, Extrato, o + para lançar, Cartões e Mais. Em Mais ficam metas, limites, compromissos, relatórios e o resto.'},
    {title: 'Anote até sem internet', go: 'lancamentos', text: 'Com o app já aberto uma vez no aparelho, o que você lançar sem conexão fica guardado e é enviado quando ela voltar.'},
    {title: 'Vencimentos na agenda e extrato direto do banco', go: 'conexoes', text: 'Em Conexões, baixe os vencimentos para a agenda do celular. No Android, com o app instalado, toque em Compartilhar no app do banco e escolha o Grana Leve.'}
  ]},
  {id: '2026-12-29', title: 'Pagamento em dois toques', items: [
    {title: 'Primeiro o jeito, depois o banco', go: 'lancamentos', text: 'Ao lançar, toque em Pix/débito, Crédito, Dinheiro ou Vale e escolha o banco. Vale também em Simular e em Contas fixas.'}
  ]},
  {id: '2026-12-27', title: 'Menos coisa na tela', items: [
    {title: 'O mês num relance', go: 'dashboard', text: 'No Início, a sobra e quanto dá para gastar por dia ficam juntos, sem repetição.'},
    {title: 'Lista em primeiro lugar', go: 'lancamentos', text: 'Importar extrato, baixar CSV e personalizar categorias foram para o menu ⋯. No celular, toque num lançamento para editar ou excluir.'},
    {title: 'Cartões e avisos mais calmos', go: 'cartoes', text: 'Os PDFs foram para o fim de Cartões, e o sino só mostra número quando chega um aviso.'}
  ]},
  {id: '2026-12-08', title: 'Conferir a fatura sem sofrimento', items: [
    {title: 'Ache o que faltou anotar', go: 'cartoes', text: 'Em cada cartão, “Conferir fatura”: digite o total do banco e veja a diferença, marcando o que já achou. As marcas ficam guardadas.'},
    {title: 'Ou deixe o app comparar', go: 'cartoes', text: 'Escolha a fatura em PDF, OFX ou CSV (lida só no seu aparelho): o app mostra o que falta, o que está a mais e o que tem outro valor, e você adiciona com um toque.'}
  ]},
  {id: '2026-12-07', title: 'Quanto posso gastar por dia?', items: [
    {title: 'Um valor por dia até o salário', go: 'dashboard', text: 'No Início, o app divide o que sobra nas contas (depois do que vence antes) pelos dias até o salário. Se faltar, mostra quanto e qual pagamento pesa mais.'},
    {title: 'Atalho “Anotar gasto”', go: 'dashboard', text: 'Com o app instalado, segure o ícone (no Android) ou clique com o botão direito (no computador) e vá direto ao lançamento.'}
  ]},
  {id: '2026-12-05', title: 'Cobrança em PDF', items: [
    {title: 'Mande a cobrança como PDF', go: 'compromissos', text: 'Em Compromissos, ao cobrar, toque em “Gerar PDF para enviar”: sai uma folha com quem deve, o que está sendo cobrado, os valores e a chave Pix, pronta para mandar.'}
  ]},
  {id: '2026-12-02', title: 'O saldo do vale segue o dia em que ele cai', items: [
    {title: 'Só conta o crédito depois que cai', go: 'cartoes', text: 'Com o dia informado, o saldo do vale espera o crédito. Caiu antes? Toque em “Já caiu”. Não caiu no dia? Toque em “Ainda não caiu”.'},
    {title: 'Recebeu antes? Não entra de novo', go: 'dashboard', text: 'No “Já caiu” do salário, um aviso lista o que você já recebeu e deixa claro que não será contado outra vez.'},
    {title: 'Cartão do salário arrumado', go: 'dashboard', text: 'Nome, valor e botão de cada ganho agora ficam alinhados, no computador e no celular.'}
  ]},
  {id: '2026-12-01', title: 'Recebeu um auxílio antes do salário?', items: [
    {title: 'Botão “Recebi antes”', go: 'dashboard', text: 'No cartão do salário, registre o auxílio home office ou outro ganho assim que cair. Quando você tocar em “Já caiu” no salário, ele não é contado de novo.'}
  ]},
  {id: '2026-11-30', title: 'Registrar quando o dinheiro cair', items: [
    {title: 'Botão “Já caiu” a qualquer momento', go: 'dashboard', text: 'No cartão do salário e em “Meu salário”, registre o salário ou um benefício assim que entrar, mesmo antes da data prevista. O do mês seguinte aparece perto da data.'},
    {title: 'Sem pergunta automática, se preferir', go: 'dashboard', text: 'Em “Meu salário”, desmarque “Perguntar já caiu? sozinho” para o app não abrir a pergunta: você registra pelo botão quando quiser.'}
  ]},
  {id: '2026-11-29', title: 'Benefícios que caem antes do salário', items: [
    {title: 'Auxílio home office e outros, em outro dia', go: 'lancamentos', text: 'Na calculadora do salário, marque “Cai separado do salário” e o dia: o benefício vira uma previsão própria, com “Recebi” no cartão do salário, e o salário não o conta de novo.'}
  ]},
  {id: '2026-11-28', title: 'Tutorial novo e configuração rápida', items: [
    {title: 'Configuração rápida', go: 'perfil', text: 'Em poucos passos: seus bancos e cartões (saldo, limite e dias da fatura), o salário e extras como vale-alimentação, contas fixas, limites e avisos. Fica em Perfil e nos Primeiros passos do Início.'},
    {title: 'Tutorial mais direto', go: 'perfil', text: 'Revisamos o tutorial para mostrar só o que importa: lançar gastos, bancos e cartões, salário, extrato, avisos e a ajuda.'}
  ]},
  {id: '2026-11-27', title: 'O dia em que o vale cai', items: [
    {title: 'Data do vale-alimentação', go: 'cartoes', text: 'No cadastro do vale, informe o dia do mês em que ele cai. O cartão mostra o próximo crédito, o calendário marca o dia e, se quiser, o app avisa quando o vale cair.'}
  ]},
  {id: '2026-11-26', title: 'Central de avisos', items: [
    {title: 'O sininho no topo', go: 'dashboard', text: 'Toque no sino para ver os avisos que já chegaram (como o do salário) e os próximos que vêm por aí. Um número no sino conta os que chegaram desde a última vez que você olhou.'},
    {title: 'As atualizações do app também ficam no sino', go: 'dashboard', text: 'Quando o app ganhar novidades, o sino mostra um número e elas ficam guardadas ali, em “Novidades do app”, para você rever quando quiser.'}
  ]},
  {id: '2026-11-25', title: 'Seu salário no celular, 13º por valor e avisos programáveis', items: [
    {title: 'O que você preencheu no computador aparece no celular', go: 'lancamentos', text: 'Os empregos da calculadora do salário (salário, descontos e ganhos) agora acompanham a sua conta: preencha uma vez e use nos dois aparelhos.'},
    {title: '13º pelo valor', go: 'lancamentos', text: 'Não sabe a média de horas extras e adicionais? Na calculadora, informe o valor do 13º: ele vale no lugar do cálculo e os descontos saem dele.'},
    {title: 'Avisos que você programa', go: 'perfil', text: 'Em Perfil, escolha o que avisar, quantos dias antes e a que horas, e programe os seus: “lançar os gastos” todo dia 5 ou “importar o extrato” toda segunda. Ligue neste aparelho para receber com o app fechado.'}
  ]},
  {id: '2026-11-24', title: '13º à parte, pular o salário do mês e celular mais leve', items: [
    {title: '13º salário antes do salário do mês', go: 'dashboard', text: 'Em “Meu salário” há um botão só para o 13º: escolha a 1ª ou a 2ª parcela, confirme o valor e o dia, e ele entra nos ganhos sem depender do salário do mês.'},
    {title: 'Já recebi o salário deste mês', go: 'dashboard', text: 'Ao prever o salário, marque que o deste mês você já recebeu: ele não é perguntado nem contado, e vale só a partir do mês que vem. Também dá para “Pular este mês” no cartão do Início.'},
    {title: 'No celular', text: 'O teclado não abre mais sozinho ao abrir um popup: toque no campo quando quiser. Entrar e criar conta também fecham arrastando para baixo, e o “+” ganhou “É salário? Calcular o líquido”.'}
  ]},
  {id: '2026-11-23', title: 'Gasto para outra pessoa no celular', items: [
    {title: 'Pagou por alguém ou dividiu? Agora no celular também', go: 'lancamentos', text: 'No “+” do celular, ao lançar um gasto, dá para marcar “Paguei por outra pessoa” ou “Dividir com outras pessoas”, como já era no computador. A parte dos outros vai para “Me devem”.'}
  ]},
  {id: '2026-11-22', title: 'Mais de um emprego, o Grana no cantinho e mais segurança', items: [
    {title: 'Mais de um emprego', go: 'lancamentos', text: 'Na calculadora do salário, toque em “Tenho mais de um emprego”: cada um tem o seu cálculo (e a sua previsão do “já caiu?”) e o líquido fixo é somado.'},
    {title: 'O Grana em todas as telas', text: 'Ele fica no cantinho, animado, com dicas de cada tela e pronto para tirar dúvidas. Dá para mandá-lo descansar (×) e chamar de volta em Perfil.'},
    {title: 'Tela de carregamento e toque repetido', text: 'Uma animação rápida do Grana ao abrir o app e ao entrar. E tocar várias vezes em “Salvar” com a internet lenta não grava mais de uma vez.'}
  ]},
  {id: '2026-11-21', title: 'Importar extrato e mais leveza', items: [
    {title: 'Importar o extrato do banco', go: 'lancamentos', text: 'No Extrato, leia o arquivo do banco: o OFX ou o CSV (gerados no app ou no site do banco) dão a leitura mais exata, e o PDF também funciona. Você confere tudo antes de importar, o app evita lançar duas vezes e dá para desfazer.'},
    {title: 'Abre mais rápido', text: 'As letras agora vêm do próprio app e o que quase ninguém usa só é carregado quando você abre.'},
    {title: 'Celular mais simples', go: 'perfil', text: 'O “Sair” ficou em Perfil, para você não sair sem querer, e a calculadora do salário mostra só o essencial primeiro.'}
  ]},
  {id: '2026-11-18', title: 'Meu salário', items: [
    {title: 'Calculadora do salário líquido', go: 'lancamentos', text: 'Em “Previstas”, informe o salário bruto e veja o líquido para CLT, servidor, MEI, autônomo, PJ ou estágio, com descontos (vale-transporte, plano de saúde…), ganhos extras, horas extras, sobreaviso, 13º e férias.'},
    {title: 'Salário previsto todo mês', go: 'dashboard', text: 'Escolha o dia em que ele cai (por exemplo, o 5º dia útil) e, quando chegar, o app pergunta “já caiu?” para você confirmar os valores do mês.'},
    {title: 'Evolução do salário', text: 'Os reajustes e o que caiu em cada mês ficam guardados para você acompanhar.'}
  ]},
  {id: '2026-11-17', title: 'Simular, Conselhos e metas', items: [
    {title: 'Simular uma compra ou ganho', go: 'simular', text: 'A guia Simular mostra como ficam as suas contas mês a mês, no cartão, à vista, financiando ou com o dinheiro de uma meta, sem registrar nada até você pedir.'},
    {title: 'Conselhos gentis', go: 'conselhos', text: 'Ideias feitas a partir dos seus próprios gastos: o que passou do limite, o que está acima do seu costume e quanto dá para guardar.'},
    {title: 'Metas sem valor alvo', go: 'metas', text: 'Dá para guardar sem um valor final e sem prazo. E o aviso de planejamento você escolhe em qual porcentagem do limite quer receber.'}
  ]}
];

export function latestId(log){ return log.length ? log[0].id : ''; }
// As novidades que a pessoa ainda não viu (as mais novas primeiro, no máximo `max`).
export function unseenReleases(log, lastSeen, max){
  return log.filter(function(r){ return r.id > (lastSeen || ''); }).slice(0, max || 3);
}
// Confere a forma do registro (usado no teste): ids de data em ordem decrescente, textos curtos e telas conhecidas.
export function validateChangelog(log, knownScreens){
  var prev = '9999-99-99';
  for (var i = 0; i < log.length; i++){
    var r = log[i];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.id)) return 'id fora do formato: ' + r.id;
    if (r.id >= prev) return 'os ids precisam diminuir de cima para baixo (' + r.id + ')';
    prev = r.id;
    if (!r.title || r.title.length > 60) return 'título ausente ou longo: ' + r.id;
    if (!r.items || r.items.length < 1 || r.items.length > 5) return 'de 1 a 5 itens por novidade: ' + r.id;
    for (var j = 0; j < r.items.length; j++){
      var it = r.items[j];
      if (!it.title || it.title.length > 60 || !it.text || it.text.length > 320) return 'item com título ou texto fora do tamanho: ' + r.id + ' #' + (j + 1);
      if (it.go && knownScreens && knownScreens.indexOf(it.go) < 0) return 'tela desconhecida em ' + r.id + ': ' + it.go;
    }
  }
  return '';
}
