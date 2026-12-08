const nf = new Intl.NumberFormat('en-ZA');

/** Counts: 19048 -> "19 048" (en-ZA uses a non-breaking space). */
export const formatCount = (n: number | null | undefined): string =>
  n === null || n === undefined ? '—' : nf.format(n);

/** delivered / sent as a percentage to one decimal. Sent of 0 is 0%. */
export const deliveryRate = (delivered: number, sent: number): number =>
  sent === 0 ? 0 : Math.round((delivered / sent) * 1000) / 10;

export const formatRate = (rate: number): string => `${rate.toFixed(1)}%`;
