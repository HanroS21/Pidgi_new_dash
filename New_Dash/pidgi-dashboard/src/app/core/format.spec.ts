import { deliveryRate, formatCount, formatRate } from './format';

// en-ZA separates thousands with a non-breaking space; compare with a plain one.
const plain = (s: string) => s.replace(/\s/g, ' ');

describe('number formatting (README: Calculations)', () => {
  it('formats counts the en-ZA way', () => {
    expect(plain(formatCount(19048))).toBe('19 048');
    expect(plain(formatCount(81999))).toBe('81 999');
    expect(formatCount(0)).toBe('0');
  });

  it('shows a dash for a figure that does not apply (null seen / billed parts)', () => {
    expect(formatCount(null)).toBe('—');
  });

  it('gives the README check-figure rates to one decimal', () => {
    expect(formatRate(deliveryRate(18424, 19048))).toBe('96.7%'); // Harbour SMS
    expect(formatRate(deliveryRate(8952, 9314))).toBe('96.1%'); // Harbour WhatsApp
    expect(formatRate(deliveryRate(208, 221))).toBe('94.1%'); // City Ward Dental SMS, 17-23 Nov
    expect(formatRate(deliveryRate(65901, 74818))).toBe('88.1%'); // Northline SMS
  });

  it('treats a sent of 0 as 0%, never NaN', () => {
    expect(deliveryRate(0, 0)).toBe(0);
    expect(formatRate(deliveryRate(0, 0))).toBe('0.0%');
  });
});
