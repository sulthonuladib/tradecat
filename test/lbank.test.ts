import { describe, expect, test } from 'bun:test';
import { lbankPriceText, lbankVolumeText, type LbankBookConfig } from '../src/lib/lbank';

const config = (overrides: Partial<LbankBookConfig> = {}): LbankBookConfig => ({
  priceMode: 'full',
  volumeMode: 'full',
  prefix: '',
  priceColor: '#ead05a',
  volumeColor: '#ead05a',
  fit: true,
  ...overrides,
});

describe('lbank price / volume text', () => {
  test('full price uses the shared price precision', () => {
    expect(lbankPriceText(858_492_000, config())).toBe('858.492.000,00');
    expect(lbankPriceText(5.5, config())).toBe('5,500');
    expect(lbankPriceText(359.982, config())).toBe('359,98');
  });

  test('compact price uses two decimals', () => {
    expect(lbankPriceText(858_492_000, config({ priceMode: 'compact' }))).toBe('858,49 jt');
    expect(lbankPriceText(359.982, config({ priceMode: 'compact' }))).toBe('359,98');
  });

  test('full volume has no fraction digits', () => {
    expect(lbankVolumeText(112_687_113, config())).toBe('112.687.113');
    expect(lbankVolumeText(4_677_624_000, config({ fit: false }))).toBe('4.677.624.000');
  });

  test('compact volume keeps two decimals, matching the other panels', () => {
    expect(lbankVolumeText(112_687_113, config({ volumeMode: 'compact' }))).toBe('112,69 jt');
    expect(lbankVolumeText(4_677_624_000, config({ volumeMode: 'compact' }))).toBe('4,68 M');
  });

  test('auto/fit switch long full values to compact', () => {
    expect(lbankVolumeText(112_687_113, config({ volumeMode: 'auto' }))).toBe('112.687.113');
    expect(lbankVolumeText(4_677_624_000, config({ volumeMode: 'auto' }))).toBe('4,68 M');
    expect(lbankVolumeText(4_677_624_000, config())).toBe('4,68 M');
  });

  test('the configured prefix is kept in both formats', () => {
    expect(lbankPriceText(858_492_000, config({ prefix: 'Rp. ', fit: false }))).toBe('Rp. 858.492.000,00');
    // `fit` compacts the prefixed full price because it no longer fits.
    expect(lbankPriceText(858_492_000, config({ prefix: 'Rp. ' }))).toBe('Rp. 858,49 jt');
    expect(lbankVolumeText(112_687_113, config({ prefix: 'Rp. ', volumeMode: 'compact' }))).toBe('Rp. 112,69 jt');
  });
});
