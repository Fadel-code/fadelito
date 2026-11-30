-- E-mail de matrículas adicionadas manualmente (sem lead no CRM)
ALTER TABLE public.eventos_lead ADD COLUMN IF NOT EXISTS email text;
