import { money, toNumber, type Decimalish } from "@/lib/invoice-format";

const LATE_FEE_DESCRIPTION = /late\s*fee/i;

export function isLateFeeLineItem(item: {
  isLateFee?: boolean | null;
  description?: string | null;
}) {
  if (item.isLateFee) return true;
  return LATE_FEE_DESCRIPTION.test(item.description?.trim() || "");
}

export type AllocatableLineItem = {
  total: Decimalish;
  isLateFee?: boolean | null;
  description?: string | null;
};

export type PriorPaymentAllocation = {
  amount: Decimalish;
  lateFeeAmount?: Decimalish | null;
};

export type PaymentAllocation = {
  baseAmount: number;
  lateFeeAmount: number;
  baseShareOfInvoice: number;
  lateFeeShareOfInvoice: number;
};

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

/** Pro-rate invoice total into monthly vs late-fee shares, then apply payment base-first. */
export function allocateInvoicePayment(args: {
  invoiceTotal: Decimalish;
  lineItems: AllocatableLineItem[];
  priorPayments: PriorPaymentAllocation[];
  paymentAmount: number;
}): PaymentAllocation {
  const invoiceTotal = roundMoney(toNumber(args.invoiceTotal));
  const paymentAmount = roundMoney(Math.max(0, args.paymentAmount));

  let lateFeeSubtotal = 0;
  let baseSubtotal = 0;
  for (const item of args.lineItems) {
    const lineTotal = toNumber(item.total);
    if (isLateFeeLineItem(item)) lateFeeSubtotal += lineTotal;
    else baseSubtotal += lineTotal;
  }
  lateFeeSubtotal = roundMoney(lateFeeSubtotal);
  baseSubtotal = roundMoney(baseSubtotal);
  const subtotal = roundMoney(lateFeeSubtotal + baseSubtotal);

  let lateFeeShareOfInvoice = 0;
  if (subtotal > 0 && lateFeeSubtotal > 0) {
    lateFeeShareOfInvoice = roundMoney(invoiceTotal * (lateFeeSubtotal / subtotal));
  }
  if (lateFeeShareOfInvoice > invoiceTotal) lateFeeShareOfInvoice = invoiceTotal;
  const baseShareOfInvoice = roundMoney(invoiceTotal - lateFeeShareOfInvoice);

  let paidLateFee = 0;
  let paidBase = 0;
  for (const payment of args.priorPayments) {
    const amount = roundMoney(toNumber(payment.amount));
    const lateFee = roundMoney(Math.min(amount, Math.max(0, toNumber(payment.lateFeeAmount))));
    paidLateFee = roundMoney(paidLateFee + lateFee);
    paidBase = roundMoney(paidBase + (amount - lateFee));
  }

  const remainingBase = Math.max(0, roundMoney(baseShareOfInvoice - paidBase));
  const remainingLateFee = Math.max(0, roundMoney(lateFeeShareOfInvoice - paidLateFee));

  const baseAmount = Math.min(paymentAmount, remainingBase);
  const lateFeeAmount = Math.min(roundMoney(paymentAmount - baseAmount), remainingLateFee);

  return {
    baseAmount: roundMoney(baseAmount),
    lateFeeAmount: roundMoney(lateFeeAmount),
    baseShareOfInvoice,
    lateFeeShareOfInvoice,
  };
}

export function formatPaymentAllocationDescription(args: {
  invoiceNumber?: string | null;
  baseAmount: number;
  lateFeeAmount: number;
  currency?: string;
}) {
  const prefix = args.invoiceNumber
    ? `Invoice payment ${args.invoiceNumber}`
    : "Invoice payment";
  const currency = args.currency || "LKR";
  const base = roundMoney(args.baseAmount);
  const lateFee = roundMoney(args.lateFeeAmount);

  if (lateFee <= 0 && base <= 0) return prefix;
  if (lateFee <= 0) return `${prefix} · Monthly ${money(base)} ${currency}`;
  if (base <= 0) return `${prefix} · Late fee ${money(lateFee)} ${currency}`;
  return `${prefix} · Monthly ${money(base)} ${currency} + Late fee ${money(lateFee)} ${currency}`;
}
