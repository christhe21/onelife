ALTER TABLE public.iq_rounds ADD COLUMN choice_offsets jsonb NOT NULL DEFAULT '{}'::jsonb;
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.iq_submit_answer(uuid,uuid,uuid,integer,integer)'::regprocedure) INTO d;
 d:=replace(d,'correct_answer:=p_choice=q.correct_index;','correct_answer:=((p_choice+coalesce((r.choice_offsets->>p_question::text)::integer,0))%4)=q.correct_index;');
 d:=replace(d,'''correctIndex'',q.correct_index','''correctIndex'',((q.correct_index-coalesce((r.choice_offsets->>p_question::text)::integer,0)+4)%4)');
 EXECUTE d;
END $$;