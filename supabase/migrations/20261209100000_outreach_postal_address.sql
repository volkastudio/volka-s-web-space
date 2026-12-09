-- Update default postal_address on outreach_campaigns and migrate existing default rows
ALTER TABLE public.outreach_campaigns
  ALTER COLUMN postal_address SET DEFAULT E'Volka Studio\nCotonou, Accra, Paris, London · hello@volkastudio.com';

UPDATE public.outreach_campaigns
SET postal_address = E'Volka Studio\nCotonou, Accra, Paris, London · hello@volkastudio.com'
WHERE postal_address = 'Volka Studio — Cotonou, Bénin · hello@volkastudio.com';
