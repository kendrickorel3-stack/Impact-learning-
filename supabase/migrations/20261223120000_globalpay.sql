-- Zenith Bank GlobalPay: allow it as a payment provider.
-- GlobalPay's own transaction reference is stored in provider_tx_id.
alter table public.payments drop constraint if exists payments_provider_check;
alter table public.payments add constraint payments_provider_check
  check (provider = any (array['flutterwave'::text, 'paystack'::text, 'globalpay'::text]));
