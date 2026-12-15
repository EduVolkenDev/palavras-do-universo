-- Align the three BRL offers whose public matrix price sat R$3.00 above the
-- active Stripe catalog price (verified 2026-12-12, first morning of the PDU
-- Meta ads): caminho_3_cartas 1290 -> 990, sinais_do_amor 1590 -> 1290,
-- clareza_urgente 2290 -> 1990. GBP amounts are unchanged. Checkout keeps
-- pricing_source 'inline', so the regional matrix in
-- src/lib/product/pricing.ts remains the amount actually charged; this update
-- keeps oracle_products.price_cents and metadata.market_prices in step with it.

with market_prices(product_key, brl_cents, gbp_cents) as (
  values
    ('caminho_3_cartas', 990, 600),
    ('sinais_do_amor', 1290, 700),
    ('clareza_urgente', 1990, 1000)
)
update public.oracle_products as product
set
  price_cents = prices.brl_cents,
  currency = 'BRL',
  metadata = coalesce(product.metadata, '{}'::jsonb)
    || jsonb_build_object(
      'market_prices',
      jsonb_build_object('BRL', prices.brl_cents, 'GBP', prices.gbp_cents),
      'default_market', 'br',
      'pricing_revision', '2026-12-12-align-with-stripe-catalog',
      'pricing_source', 'inline'
    ),
  updated_at = now()
from market_prices as prices
where product.product_key = prices.product_key
  and product.status = 'active';
