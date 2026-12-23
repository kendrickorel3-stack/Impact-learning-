-- Zenith Bank GlobalPay: remember GlobalPay's own transaction reference
-- (needed to query the payment) next to our tx_ref.
alter table public.payments add column if not exists gateway_ref text;
create index if not exists payments_gateway_ref_idx on public.payments (gateway_ref) where gateway_ref is not null;
