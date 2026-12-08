/*
 * Busca em “Ganhos e gastos”: cada palavra digitada precisa bater em algo do lançamento (todas, em qualquer ordem). Uma palavra
 * pode ser: parte de um nome (descrição, categoria, cartão, conta, pessoa), uma data (10, 10/12, 12/2026, 10/12/2026,
 * 2026-12-10, dez ou dezembro, 2026) ou um valor (150, 150,5, 150,50, 1.234,56, R$ 150). Valor sem centavos acha qualquer
 * centavo daquele real (150 acha 150,00 e 150,75); com centavos, o valor exato. Também vale o total de uma compra parcelada.
 */
var MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function fold(s){ return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
export function searchTokens(q){
  return fold(q).replace(/r\$\s*/g, '').split(/\s+/).filter(Boolean);
}

// Valor digitado → {int, dec: '' | '5' | '50'} ou null se não parece um valor.
function typedAmount(tok){
  var t = tok.replace(/^[-+]/, '');
  if (!/^\d[\d.,]*$/.test(t) || /[.,]$/.test(t) || /[.,]{2}/.test(t)) return null;
  var comma = t.lastIndexOf(','), dot = t.lastIndexOf('.'), intPart = t, dec = '';
  if (comma >= 0){ intPart = t.slice(0, comma); dec = t.slice(comma + 1); }
  else if (dot >= 0 && !/^\d{1,3}(\.\d{3})+$/.test(t)){ intPart = t.slice(0, dot); dec = t.slice(dot + 1); }   // 89.90 = decimal; 1.234 = mil
  if (dec.length > 2 || !/^\d*$/.test(dec)) return null;
  intPart = intPart.replace(/\./g, '');
  return /^\d+$/.test(intPart) ? {int: Number(intPart), dec: dec} : null;
}
function amountMatches(tok, value){
  var a = typedAmount(tok), v = Math.abs(Number(value));
  if (!a || !isFinite(v)) return false;
  var cents = Math.round(v * 100);
  if (a.dec === '') return Math.floor(cents / 100) === a.int;
  var typed = a.int * 100 + Number((a.dec + '0').slice(0, 2));
  return a.dec.length === 2 ? cents === typed : Math.floor(cents / 10) === Math.floor(typed / 10);
}

// Data AAAA-MM-DD × palavra.
function dateMatches(tok, iso){
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return false;
  var y = m[1], mo = Number(m[2]), d = Number(m[3]), p;
  if ((p = /^(\d{1,2})$/.exec(tok))) return Number(p[1]) === d;
  if ((p = /^(\d{1,2})[/.-](\d{1,2})$/.exec(tok))) return Number(p[1]) === d && Number(p[2]) === mo;
  if ((p = /^(\d{1,2})[/.-](\d{4})$/.exec(tok))) return Number(p[1]) === mo && p[2] === y;
  if ((p = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(tok))) return Number(p[1]) === d && Number(p[2]) === mo && (p[3].length === 4 ? p[3] === y : p[3] === y.slice(2));
  if (/^\d{4}$/.test(tok)) return tok === y;
  if ((p = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(tok))) return p[1] === y && Number(p[2]) === mo && (p[3] === undefined || Number(p[3]) === d);
  if (/^[a-z]{3,}$/.test(tok)) return MONTHS[mo - 1].indexOf(tok) === 0;
  return false;
}

// haystack: texto já sem acento e em minúsculas (descrição, categoria, cartão, conta, pessoas…).
export function txMatches(t, tokens, haystack){
  if (!tokens.length) return true;
  var values = [t.amount, t.installment && t.installment.totalAmount, t.split && t.split.total];
  return tokens.every(function(tok){
    return haystack.indexOf(tok) >= 0 || dateMatches(tok, t.date) || values.some(function(v){ return v !== undefined && v !== null && amountMatches(tok, v); });
  });
}
