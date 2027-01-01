/*
 * Ícone em linha de cada categoria que já vem no app (o mesmo traço do resto da interface).
 * Categoria criada pela pessoa, ou padrão com o emoji trocado por ela, continua com o emoji escolhido.
 */
import {DEFAULT_EMOJI, DEFAULT_EXPENSE_CATS, DEFAULT_INCOME_CATS} from '../domain/categories.js';
import {escapeHtml, icon} from './dom.js';

var LINE = {moradia: 'home', alimentacao: 'food', transporte: 'bus', lazer: 'party', saude: 'health', educacao: 'study', compras: 'bag', dividas: 'note', outros: 'box',
  salario: 'work', freelance: 'laptop', presente: 'gift', recebimento: 'receive', outros_receita: 'coins'};
var OWN_EMOJI = {};
DEFAULT_EXPENSE_CATS.concat(DEFAULT_INCOME_CATS).forEach(function(c){ OWN_EMOJI[c.id] = c.emoji; });

// c = categoria (com id e emoji) ou null.
export function categoryIcon(c){
  if (!c) return icon('box');
  return LINE[c.id] && (!c.emoji || c.emoji === OWN_EMOJI[c.id]) ? icon(LINE[c.id]) : escapeHtml(c.emoji || DEFAULT_EMOJI);
}
// Bolinha com o ícone, na cor da categoria.
export function categoryBadge(c, cls){
  return '<span class="cat-badge' + (cls ? ' ' + cls : '') + '" style="--cat:' + escapeHtml(c && c.color ? c.color : 'var(--text-muted)') + '" aria-hidden="true">' + categoryIcon(c) + '</span>';
}
// Bolinha com um ícone qualquer do app: tone = cor ('var(--good)'); vazio = verde da marca.
export function toneIcon(name, tone, cls){
  return '<span class="tone' + (cls ? ' ' + cls : '') + '" style="--tone:' + (tone || 'var(--brand)') + '" aria-hidden="true">' + icon(name) + '</span>';
}
// Ícone da meta pelo nome que a pessoa deu (“Viagem para o Chile” → avião). Sem palavra conhecida, o alvo.
var GOAL = [['plane', /viag|f[ée]rias|passage|praia|interc[âa]mbio/i], ['umbrella', /reserva|emerg|seguran|imprevist/i], ['home', /casa|ap[êe]\b|aparta|im[óo]vel|reforma|m[óo]ve/i], ['car', /carro|moto|ve[íi]culo|cnh/i],
  ['phone', /celular|telefone|iphone/i], ['laptop', /notebook|computador|\bpc\b|laptop/i], ['study', /curso|facul|estud|escola|p[óo]s/i], ['gift', /present|natal|anivers/i], ['party', /festa|casament|show|formatura/i],
  ['health', /sa[úu]de|dent|cirurg|tratament/i], ['baby', /beb[êe]|filh|enxoval/i], ['pet', /\bpet\b|cachorr|gato/i], ['work', /neg[óo]cio|empresa|trabalho/i], ['trend-up', /invest|aposent/i]];
export function goalIcon(name){ var hit = GOAL.filter(function(g){ return g[1].test(name || ''); })[0]; return icon(hit ? hit[0] : 'target'); }
