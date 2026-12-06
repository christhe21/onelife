ALTER TABLE public.iq_questions ADD COLUMN bank_variant integer;
CREATE UNIQUE INDEX iq_bank_variant_idx ON public.iq_questions(section,level,bank_variant) WHERE bank_variant IS NOT NULL;
CREATE OR REPLACE FUNCTION public.iq_checked_bank_question(s text,l integer,v integer) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE a integer:=2+l+v; b integer:=2+(v%5); answer integer; prompt text; explanation text; unit text:=''; k integer:=v%4;
BEGIN
IF s='math' THEN
 CASE k
 WHEN 0 THEN answer:=a+b; prompt:=format('What is %s + %s?',a,b); explanation:=format('Adding %s and %s gives %s.',a,b,answer);
 WHEN 1 THEN answer:=a*b; prompt:=format('What is %s × %s?',a,b); explanation:=format('%s groups of %s equals %s.',a,b,answer);
 WHEN 2 THEN answer:=a; prompt:=format('If x + %s = %s, what is x?',b,a+b); explanation:=format('Subtract %s from both sides: x = %s.',b,a);
 ELSE answer:=a; prompt:=format('What is %s divided by %s?',a*b,b); explanation:=format('%s × %s = %s, so the quotient is %s.',a,b,a*b,a);
 END CASE;
ELSIF s='general' THEN
 CASE k
 WHEN 0 THEN answer:=a+4*b; prompt:=format('What comes next: %s, %s, %s, %s, ?',a,a+b,a+2*b,a+3*b); explanation:=format('Each step adds %s, so the next number is %s.',b,answer);
 WHEN 1 THEN answer:=a*8; prompt:=format('What comes next: %s, %s, %s, ?',a,a*2,a*4); explanation:=format('Each number doubles, giving %s next.',answer);
 WHEN 2 THEN answer:=a; prompt:=format('A bag has %s red stones and %s blue stones. After removing every blue stone, how many stones remain?',a,b); explanation:=format('Only the %s red stones remain.',a);
 ELSE answer:=a+3*b; prompt:=format('Complete the pattern: %s, %s, ?, %s.',a,a+b,a+3*b); answer:=a+2*b; explanation:=format('Adding %s each time gives the missing number %s.',b,answer);
 END CASE;
ELSIF s='biology' THEN
 CASE k
 WHEN 0 THEN answer:=a*2; prompt:=format('In a simplified model, every cell divides once into two cells. Starting with %s cells, how many are present after one division?',a); explanation:=format('One division doubles the count: %s × 2 = %s.',a,answer);
 WHEN 1 THEN answer:=a*6; prompt:=format('A heart model pumps %s millilitres of blood per beat. How many millilitres are pumped in 6 beats?',a); explanation:=format('Volume = volume per beat × beats = %s × 6 = %s mL.',a,answer); unit:=' mL';
 WHEN 2 THEN answer:=a*b; prompt:=format('A microscope has a %s× eyepiece and a %s× objective lens. What is the total magnification?',a,b); explanation:=format('Total magnification multiplies the lens magnifications: %s × %s = %s×.',a,b,answer); unit:='×';
 ELSE answer:=a; prompt:=format('In a double-stranded DNA sample there are %s adenine bases. Each adenine pairs with one thymine. How many thymine bases are there?',a); explanation:=format('Adenine pairs with thymine one-to-one, so there are %s thymine bases.',a);
 END CASE;
ELSIF s='chemistry' THEN
 CASE k
 WHEN 0 THEN answer:=a*2; prompt:=format('Each water molecule (H2O) contains two hydrogen atoms. How many hydrogen atoms are in %s water molecules?',a); explanation:=format('Two hydrogen atoms per molecule × %s molecules = %s hydrogen atoms.',a,answer);
 WHEN 1 THEN answer:=a*3; prompt:=format('Each carbon dioxide molecule (CO2) contains three atoms in total. How many atoms are in %s CO2 molecules?',a); explanation:=format('One carbon plus two oxygen atoms makes 3 atoms per molecule; %s × 3 = %s.',a,answer);
 WHEN 2 THEN answer:=a; prompt:=format('A neutral atom has %s protons. How many electrons does it have?',a); explanation:=format('Neutral atoms have equal numbers of protons and electrons, so %s electrons.',answer);
 ELSE answer:=a+b; prompt:=format('An atom contains %s protons and %s neutrons. What is its mass number?',a,b); explanation:=format('Mass number counts protons plus neutrons: %s + %s = %s.',a,b,answer);
 END CASE;
ELSIF s='physics' THEN
 CASE k
 WHEN 0 THEN answer:=a*b; prompt:=format('An object moves at a constant %s metres per second for %s seconds. How far does it travel?',a,b); explanation:=format('Distance = speed × time = %s × %s = %s metres.',a,b,answer); unit:=' m';
 WHEN 1 THEN answer:=a*b; prompt:=format('A %s kg object accelerates at %s metres per second squared. What net force acts on it?',a,b); explanation:=format('Newton''s second law: force = mass × acceleration = %s × %s = %s N.',a,b,answer); unit:=' N';
 WHEN 2 THEN answer:=a; prompt:=format('An object travels %s metres in %s seconds at constant speed. What is its speed in metres per second?',a*b,b); explanation:=format('Speed = distance / time = %s / %s = %s m/s.',a*b,b,answer); unit:=' m/s';
 ELSE answer:=a*b; prompt:=format('A circuit carries %s amperes through a %s ohm resistor. Under Ohm''s law, what is the voltage?',a,b); explanation:=format('Voltage = current × resistance = %s × %s = %s V.',a,b,answer); unit:=' V';
 END CASE;
ELSIF s='economics' THEN
 CASE k
 WHEN 0 THEN answer:=a; prompt:=format('A stall earns %s currency units in revenue and pays %s in costs. What is its profit?',a+b,b); explanation:=format('Profit = revenue minus costs = %s - %s = %s.',a+b,b,a);
 WHEN 1 THEN answer:=a*b; prompt:=format('A seller sells %s items at %s currency units each. What is total revenue?',a,b); explanation:=format('Revenue = number sold × price = %s × %s = %s.',a,b,answer);
 WHEN 2 THEN answer:=a; prompt:=format('A person earns %s currency units and spends %s. How much is left to save?',a+b,b); explanation:=format('Savings = income minus spending = %s - %s = %s.',a+b,b,a);
 ELSE answer:=a*b; prompt:=format('A household saves %s currency units per week for %s weeks. Ignoring interest, what are its total savings?',a,b); explanation:=format('Total savings = weekly savings × weeks = %s × %s = %s.',a,b,answer);
 END CASE;
ELSE RAISE EXCEPTION 'Invalid section'; END IF;
RETURN jsonb_build_object('prompt',prompt,'choices',jsonb_build_array((answer+1)::text||unit,(answer-1)::text||unit,answer::text||unit,(answer+3)::text||unit),'correct_index',2,'explanation',explanation,'difficulty',1+(l-1)/10);
END $$;
REVOKE ALL ON FUNCTION public.iq_checked_bank_question(text,integer,integer) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.iq_checked_bank_question(text,integer,integer) TO service_role;
DO $$ DECLARE s text; l integer; v integer; q jsonb; BEGIN
FOREACH s IN ARRAY ARRAY['general','math','biology','chemistry','physics','economics'] LOOP
FOR l IN 1..30 LOOP
FOR v IN 1..20 LOOP
q:=public.iq_checked_bank_question(s,l,v);
INSERT INTO public.iq_questions(section,level,bank_variant,difficulty,prompt,choices,correct_index,explanation,source) VALUES(s,l,v,(q->>'difficulty')::integer,q->>'prompt',q->'choices',(q->>'correct_index')::integer,q->>'explanation','bank');
END LOOP; END LOOP; END LOOP;
END $$;