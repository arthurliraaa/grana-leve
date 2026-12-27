/*
 * Dívidas ("Eu devo"): {totalAmount, paidAmount, monthlyPayment?}. Contas em centavos.
 */
import {money} from './money.js';

export function debtLeft(d){ return money(Math.max(0, Number(d.totalAmount || 0) - Number(d.paidAmount || 0))); }
// Com parcela mensal: {per, total (nº de parcelas), left (quantas faltam, a última pode ser menor)}; sem ela, null.
export function debtInstallments(d){
  var per = Number(d.monthlyPayment) || 0;
  if (!(per > 0)) return null;
  return {per: per, total: Math.ceil(Number(d.totalAmount || 0) / per - 0.0001), left: Math.ceil(debtLeft(d) / per - 0.0001)};
}
// Novo valor pago depois de um pagamento (nunca passa do total).
export function debtPay(d, amount){ return money(Math.min(Number(d.totalAmount), Number(d.paidAmount || 0) + Number(amount))); }
