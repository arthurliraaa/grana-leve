/*
 * Lançamento por mensagem: entende frases como "gastei 32,50 no mercado" ou
 * "recebi 1.500 de salário ontem" e devolve lançamentos estruturados.
 * É um leitor baseado em regras (palavras-chave), não uma IA.
 *
 * Não depende do navegador: o mesmo arquivo pode ser usado no futuro
 * servidor do WhatsApp (Node: import {parse} from './parser.js').
 */

var EXPENSE_WORDS = /\b(gastei|gasto|gastos|paguei|pagar|pago|comprei|compra|compras|torrei|saiu|sa[ií]ram|debitou|conta de)\b/;
var INCOME_WORDS = /\b(recebi|receb[ie]|ganhei|ganho|entrou|entraram|caiu|ca[ií]ram|vendi|me pagou|me pagaram|depositaram|sal[aá]rio|recebeu|recebid[oa]s?|creditad[oa])\b/;
// Jeito dos avisos de banco: “Pix enviado”, “Você pagou”, “Pagamento aprovado”.
var BANK_EXPENSE = /\b(pix enviado|transfer[eê]ncia enviada|voc[eê] (?:pagou|transferiu|enviou)|pagamento (?:aprovado|efetuado|realizado|confirmado))\b/;
var BANK_TEXT = /\b(aprovad[oa]|recebeu|pix (?:recebido|enviado)|transfer[eê]ncia (?:recebida|enviada)|(?:final|terminad[oa] em) \d{4})\b/;
var NOTHING = /^\s*(n[aã]o|nada|nenhum[a]?|n[aã]o tive|sem gastos?|nops?|negativo)\b/;

// Palavra-chave -> categoria. A primeira que aparecer no texto vence.
var EXPENSE_KEYWORDS = [
  ['alimentacao', ['mercado','supermercado','almo[cç]o','jantar','janta','lanche','ifood','restaurante','padaria','comida','pizza','hamb[uú]rguer','caf[eé]','feira','a[cç]ougue','delivery','marmita','sorvete','p[aã]o']],
  ['transporte', ['uber','99','[oô]nibus','gasolina','combust[ií]vel','metr[oô]','passagem','estacionamento','t[aá]xi','bilhete','ped[aá]gio','oficina']],
  ['moradia', ['aluguel','luz','energia','[aá]gua','condom[ií]nio','internet','g[aá]s','iptu','reforma']],
  ['lazer', ['cinema','show','bar','festa','netflix','spotify','streaming','viagem','jogo','game','ingresso','balada','cerveja']],
  ['saude', ['farm[aá]cia','rem[eé]dio','m[eé]dico','consulta','dentista','exame','plano de sa[uú]de','academia','terapia']],
  ['educacao', ['curso','faculdade','livro','escola','mensalidade','material escolar','apostila']],
  ['compras', ['roupa','t[eê]nis','sapato','shopping','presente','amazon','shopee','mercado livre','celular','eletr[oô]nico','maquiagem']]
];
var INCOME_KEYWORDS = [
  ['salario', ['sal[aá]rio','pagamento do trabalho','holerite']],
  ['freelance', ['freela','freelance','bico','extra','servi[cç]o','trabalho','venda','vendi']],
  ['presente', ['presente','mesada','ajuda','pix da m[aã]e','pix do pai']],
  ['recebimento', ['me pagou','me pagaram','devolveu','emprest']]
];

function norm(s){ return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
function pad2(n){ return String(n).padStart(2, '0'); }
function dateKey(d){ return d.getFullYear() + '-' + pad2(d.getMonth()+1) + '-' + pad2(d.getDate()); }

// "1.500,00" -> 1500 | "32,50" -> 32.5 | "32.50" -> 32.5 | "2 mil" -> 2000 | "R$ 40" -> 40
// O número não pode estar colado em outros dígitos ou letras ("abc123", "1.500,005").
var AMOUNT_RE = /(?:r\$\s*)?(?<![\d.,:a-zà-ú])(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d.,]*\d)(\s*mil\b)?\s*(?:reais|real|conto|contos|pila|r\$)?/gi;
// Com “R$” na frente não há dúvida: esse número ganha dos outros (“cartão final 1234 R$ 58,90”).
var MONEY_RE = /r\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d.,]*\d)(\s*mil\b)?/i;
// Números que não são o valor: o dia ("dia 15"), a data ("05/10"), a hora ("às 10h", "10:30"), a porcentagem ("10%"),
// o número de parcelas ("3x"), o final do cartão ("final 1234", "**** 1234") e pedaços de CPF ou CNPJ.
var NOT_AMOUNT_BEFORE = /(?:\b(?:dia|final|terminad[oa] em)|[*•/]|\d-)\s*$/;
var NOT_AMOUNT_AFTER = /^\s*(?:h\b|hs\b|horas?\b|:\d|%|º|ª|°|x\b)|^[/-]\d/;
export function parseAmount(text){
  var m = MONEY_RE.exec(text);
  AMOUNT_RE.lastIndex = 0;
  while (!m && (m = AMOUNT_RE.exec(text))){
    var start = m.index + m[0].indexOf(m[1]);
    if (!m[2] && (NOT_AMOUNT_BEFORE.test(text.slice(0, start)) || NOT_AMOUNT_AFTER.test(text.slice(start + m[1].length)))){ m = null; continue; }
    break;
  }
  if (!m) return null;
  var raw = m[1], value;
  if (/\.\d{3}/.test(raw)) value = Number(raw.replace(/\./g, '').replace(',', '.'));
  else value = Number(raw.replace(',', '.'));
  if (m[2]) value *= 1000;
  if (!isFinite(value) || value <= 0) return null;
  return {value: Math.round(value * 100) / 100, index: m.index, length: m[0].length};
}

// Data da frase: {date: 'AAAA-MM-DD', guessed}. guessed = a data foi suposta e a revisão deve
// chamar atenção para ela.
// "dia N" é o dia N deste mês ou, se ainda não chegou, do mês passado. Se esse mês não tem o dia
// ("dia 31" em 05/03: fevereiro não tem 31), vale o último mês antes dele que tem (31/01), marcado
// como suposto.
// "05/10" (ou "em 5/10") é a data escrita; sem ano, a mais recente que já passou. "parcela 02/10" não é data.
var DATE_RE = /(?<!parc(?:ela)?\.?\s*)(?:\b(?:em|dia)\s+(\d{1,2})|\b(\d{2}))\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/;
var DATE_WORDS = /\b(hoje|ontem|anteontem|dia \d{1,2})\b/;
function hasDate(text){ return DATE_WORDS.test(text) || DATE_RE.test(text); }
function writtenDate(text, today){
  var m = DATE_RE.exec(text);
  if (!m) return null;
  var day = Number(m[1] || m[2]), month = Number(m[3]), year = m[4] ? Number(m[4]) + (m[4].length === 2 ? 2000 : 0) : today.getFullYear();
  var d = new Date(year, month - 1, day);
  if (!m[4] && d > today) d = new Date(year - 1, month - 1, day);
  if (d.getMonth() !== month - 1 || d.getDate() !== day) return {date: dateKey(today), guessed: true};
  return {date: dateKey(d), guessed: false};
}
function parseDate(text, today){
  var written = writtenDate(text, today);
  if (written) return written;
  var d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (/\banteontem\b/.test(text)){ d.setDate(d.getDate() - 2); return {date: dateKey(d), guessed: false}; }
  if (/\bontem\b/.test(text)){ d.setDate(d.getDate() - 1); return {date: dateKey(d), guessed: false}; }
  var m = /\bdia (\d{1,2})\b/.exec(text);
  if (m){
    var day = Number(m[1]);
    if (day >= 1 && day <= 31){
      var back = day > d.getDate() ? 1 : 0, guessed = false;
      while (day > new Date(d.getFullYear(), d.getMonth() - back + 1, 0).getDate()){ back++; guessed = true; }
      return {date: dateKey(new Date(d.getFullYear(), d.getMonth() - back, day)), guessed: guessed};
    }
  }
  return {date: dateKey(d), guessed: false};
}

// "em 3x" (valor total) ou "3x de 100" (valor de cada parcela). Retorna o texto sem esse trecho.
var INSTALL_RE = /(?:\bem\s+)?\b(\d{1,2})\s*x\b(?:\s+de\s+(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?))?/;
function findInstallments(text){
  var m = INSTALL_RE.exec(text);
  if (!m) return null;
  var n = Number(m[1]);
  if (n < 2 || n > 24) return null;
  var per = m[2] ? parseAmount(m[2]) : null;
  return {count: n, perInstallment: per ? per.value : null, rest: text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)};
}

function findCategory(text, table){
  var best = null;
  table.forEach(function(entry){
    entry[1].forEach(function(word){
      var re = new RegExp('(^|[^a-zà-ú0-9])' + word + '($|[^a-zà-ú0-9])');
      var m = re.exec(text);
      if (m && (best === null || m.index < best.index)) best = {id: entry[0], index: m.index, word: m[0].trim()};
    });
  });
  return best;
}

// Categoria pelas palavras de um texto ("mercado" -> alimentacao). Retorna o id ou ''.
export function categoryFromText(text, type){
  var c = findCategory(norm(text), type === 'income' ? INCOME_KEYWORDS : EXPENSE_KEYWORDS);
  return c ? c.id : '';
}

function findPayment(text){
  if (/\b(no |do |com o |pelo )?cart[aã]o\b|\bcr[eé]dito\b|\bparcel|\b\d{1,2}\s*x\b/.test(text)) return 'cartao';
  if (/\b(vale|vr|va|ticket|alelo|sodexo|flash)\b/.test(text)) return 'vale';
  if (/\b(pix|d[eé]bito|dinheiro|esp[eé]cie)\b/.test(text)) return 'conta';
  return null;
}

// Tira verbos, valor, datas e conectores para sobrar uma descrição curta.
// Trabalha por palavras porque o \b do JavaScript não entende letras acentuadas.
var STOP = ('gastei gasto gastos paguei pagar pago comprei compra compras torrei saiu saíram sairam debitou ' +
  'recebi recebe ganhei ganho entrou entraram caiu caíram cairam vendi pagou pagaram depositaram me ' +
  'hoje ontem anteontem dia reais real r$ conto contos pila mil eu com de do da dos das no na nos nas em um uma ' +
  'pra para o a os as cartão cartao crédito credito débito debito pix vale também tambem mais foi').split(' ');
// Palavras dos avisos de banco que não dizem nada sobre a compra: só saem quando o texto é de banco.
var BANK_STOP = ('aprovada aprovado você voce recebeu recebido recebida enviado enviada pagamento transferência transferencia ' +
  'realizada realizado efetuado confirmado valor às').split(' ');
function describe(text, amount){
  var s = text, bank = BANK_TEXT.test(text) || BANK_EXPENSE.test(text);
  if (amount) s = s.slice(0, amount.index) + ' ' + s.slice(amount.index + amount.length);
  s = s.replace(DATE_RE, ' ').replace(/\b(?:final|terminad[oa] em)\s*\d+/g, ' ').replace(/\b\d{1,2}(?::\d{2}|h\d{0,2})\b/g, ' ').replace(/\d[\d.]*[/-][\d-]+/g, ' ');
  var words = s.replace(/[^0-9a-zà-ú\s$-]/g, ' ').split(/\s+/).filter(function(w){
    return w && STOP.indexOf(w) < 0 && !/^[\d-]+$/.test(w) && !(bank && BANK_STOP.indexOf(w) >= 0);
  });
  if (!words.length) return '';
  s = words.join(' ').slice(0, 60);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Divide "gastei 30 no mercado e 20 no uber" em duas partes, cada uma com seu valor.
function splitItems(text){
  // A vírgula só separa itens quando vem seguida de espaço ("32,50" é um valor só).
  var parts = text.split(/\s*(?:,(?=\s)|;|(?<![0-9a-zà-ú])(?:e|tamb[eé]m|mais)(?![0-9a-zà-ú]))\s*/);
  var items = [], carry = '';
  parts.forEach(function(p){
    if (!p) return;
    if (parseAmount(p)){ items.push(carry ? carry + ' ' + p : p); carry = ''; }
    else if (items.length) items[items.length - 1] += ' ' + p;
    else carry += (carry ? ' ' : '') + p;
  });
  if (carry && items.length) items[items.length - 1] += ' ' + carry;
  return items;
}

/**
 * parse(texto, {today: Date}) ->
 *   {nothing: true}                         quando a pessoa diz que não teve nada
 *   {items: [{type, amount, category, description, date, paymentMethod, installments, recognized}]}
 *   {error: 'mensagem'}                     quando não deu para entender
 */
export function parse(input, opts){
  opts = opts || {};
  var today = opts.today || new Date();
  var text = norm(input);
  if (!text) return {error: 'Escreva o que aconteceu, por exemplo: “gastei 30 no mercado”.'};
  if (NOTHING.test(text) && !parseAmount(text)) return {nothing: true};

  var chunks = splitItems(text);
  if (!chunks.length) return {error: 'Não encontrei o valor. Tente algo como “gastei 25 no almoço” ou “recebi 1.500 de salário”.'};

  var lastType = null, lastPayment = null, items = [];
  var globalDate = parseDate(text, today);
  chunks.forEach(function(chunk){
    var inst = findInstallments(chunk);
    var payText = chunk;
    if (inst) chunk = inst.rest;
    var amount = parseAmount(chunk);
    if (!amount && inst && inst.perInstallment) amount = {value: 0, index: chunk.length, length: 0};
    if (!amount) return;
    if (inst && inst.perInstallment) amount.value = Math.round(inst.perInstallment * inst.count * 100) / 100;
    var isIncome = INCOME_WORDS.test(chunk), isExpense = EXPENSE_WORDS.test(chunk) || BANK_EXPENSE.test(chunk);
    var inherited = !isIncome && !isExpense && !!lastType;  // "gastei 30 no mercado e 20 no uber": o 2º herda o verbo
    var type = isIncome && !isExpense ? 'income' : isExpense ? 'expense' : (lastType || (INCOME_WORDS.test(text) && !EXPENSE_WORDS.test(text) ? 'income' : 'expense'));
    lastType = type;
    var cat = findCategory(chunk, type === 'income' ? INCOME_KEYWORDS : EXPENSE_KEYWORDS);
    var payment = type === 'expense' ? (findPayment(payText) || lastPayment) : null;
    if (type === 'expense') lastPayment = payment;
    var hasOwnDate = hasDate(chunk), anyDate = hasOwnDate || hasDate(text);
    var date = hasOwnDate ? parseDate(chunk, today) : globalDate;
    items.push({
      type: type,
      amount: amount.value,
      category: cat ? cat.id : (type === 'income' ? 'outros_receita' : 'outros'),
      description: describe(chunk, amount) || (cat ? cat.word.charAt(0).toUpperCase() + cat.word.slice(1) : ''),
      date: date.date,
      paymentMethod: payment,
      installments: inst && type === 'expense' ? inst.count : 1,
      // O que veio de palavras da frase (true) e o que foi suposto (false), para a revisão destacar.
      recognized: {
        type: isIncome || isExpense || inherited,
        category: !!cat,
        payment: type === 'income' || !!findPayment(payText),
        date: anyDate && !date.guessed
      }
    });
  });
  if (!items.length) return {error: 'Não encontrei o valor. Tente algo como “gastei 25 no almoço” ou “recebi 1.500 de salário”.'};
  return {items: items};
}
