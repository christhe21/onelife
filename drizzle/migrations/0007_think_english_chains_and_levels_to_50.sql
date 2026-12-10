ALTER TABLE public.iq_questions DROP CONSTRAINT iq_questions_section_check, ADD CONSTRAINT iq_questions_section_check CHECK (section IN ('general','math','biology','chemistry','physics','economics','english'));
ALTER TABLE public.iq_progress DROP CONSTRAINT iq_progress_section_check, ADD CONSTRAINT iq_progress_section_check CHECK (section IN ('general','math','biology','chemistry','physics','economics','english'));
ALTER TABLE public.iq_attempts DROP CONSTRAINT iq_attempts_section_check, ADD CONSTRAINT iq_attempts_section_check CHECK (section IN ('general','math','biology','chemistry','physics','economics','english'));
ALTER TABLE public.iq_questions ADD COLUMN reference text, ADD COLUMN topic text, ADD COLUMN chain_id text, ADD COLUMN chain_step integer;
CREATE INDEX iq_questions_chain_idx ON public.iq_questions(chain_id) WHERE chain_id IS NOT NULL;
CREATE UNIQUE INDEX iq_questions_bank_key ON public.iq_questions(section,level,bank_variant);
UPDATE public.iq_questions SET reference = CASE section WHEN 'math' THEN 'OpenStax Prealgebra 2e' WHEN 'biology' THEN 'OpenStax Biology 2e' WHEN 'chemistry' THEN 'OpenStax Chemistry 2e' WHEN 'physics' THEN 'OpenStax College Physics' WHEN 'economics' THEN 'OpenStax Principles of Economics 3e' ELSE 'Standard reasoning formats' END WHERE source='bank';
DO $$ DECLARE s text; l integer; v integer; q jsonb; BEGIN
FOREACH s IN ARRAY ARRAY['general','math','biology','chemistry','physics','economics'] LOOP
FOR l IN 31..50 LOOP FOR v IN 1..20 LOOP
q:=public.iq_checked_bank_question(s,l,v);
INSERT INTO public.iq_questions(section,level,bank_variant,difficulty,prompt,choices,correct_index,explanation,source,reference) VALUES(s,l,v,(q->>'difficulty')::integer,q->>'prompt',q->'choices',(q->>'correct_index')::integer,q->>'explanation','bank',CASE s WHEN 'math' THEN 'OpenStax Prealgebra 2e' WHEN 'biology' THEN 'OpenStax Biology 2e' WHEN 'chemistry' THEN 'OpenStax Chemistry 2e' WHEN 'physics' THEN 'OpenStax College Physics' WHEN 'economics' THEN 'OpenStax Principles of Economics 3e' ELSE 'Standard reasoning formats' END) ON CONFLICT DO NOTHING;
END LOOP; END LOOP; END LOOP; END $$;