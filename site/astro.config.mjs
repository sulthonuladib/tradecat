import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  site: 'https://sulthonuladib.github.io',
  base: '/tradecat',
  integrations: [
    starlight({
      title: 'TradeCat',
      description:
        'IDR orderbook conversion and deposit/withdraw status for Gate, MEXC, Binance, KuCoin, Bybit, OKX, Bitget, LBank, HTX, Indodax, Mobee, Tokocrypto and Reku.',
      favicon: '/favicon.svg',
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/sulthonuladib/tradecat',
        },
      ],
      sidebar: [
        {
          label: 'Start here',
          items: [
            { label: 'Overview', slug: 'index' },
            { label: 'Install', slug: 'install' },
            { label: 'Rate updater', slug: 'rate-updater' },
          ],
        },
        {
          label: 'Exchanges',
          items: [
            { label: 'All exchanges', slug: 'exchanges' },
            { label: 'Gate', slug: 'exchanges/gate' },
            { label: 'MEXC', slug: 'exchanges/mexc' },
            { label: 'Binance', slug: 'exchanges/binance' },
            { label: 'KuCoin', slug: 'exchanges/kucoin' },
            { label: 'Bybit', slug: 'exchanges/bybit' },
            { label: 'OKX', slug: 'exchanges/okx' },
            { label: 'Bitget', slug: 'exchanges/bitget' },
            { label: 'LBank', slug: 'exchanges/lbank' },
            { label: 'HTX', slug: 'exchanges/htx' },
            { label: 'Indodax', slug: 'exchanges/indodax' },
            { label: 'Mobee', slug: 'exchanges/mobee' },
            { label: 'Tokocrypto', slug: 'exchanges/tokocrypto' },
            { label: 'Reku', slug: 'exchanges/reku' },
          ],
        },
        {
          label: 'Reference',
          items: [
            { label: 'Configuration', slug: 'configuration' },
            { label: 'Troubleshooting', slug: 'troubleshooting' },
            { label: 'Development', slug: 'development' },
          ],
        },
      ],
    }),
  ],
});
