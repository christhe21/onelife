CREATE TABLE public.iq_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section text NOT NULL CHECK (section IN ('general', 'math', 'biology', 'chemistry', 'physics', 'economics')),
  level integer NOT NULL DEFAULT 1 CHECK (level >= 1),
  difficulty integer NOT NULL DEFAULT 1 CHECK (difficulty >= 1),
  prompt text NOT NULL,
  choices jsonb NOT NULL,
  correct_index integer NOT NULL CHECK (correct_index >= 0 AND correct_index <= 3),
  explanation text NOT NULL,
  source text NOT NULL DEFAULT 'bank' CHECK (source IN ('bank', 'ai')),
  report_count integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.iq_questions TO service_role;
ALTER TABLE public.iq_questions ENABLE ROW LEVEL SECURITY;

CREATE INDEX iq_questions_section_level_active_idx ON public.iq_questions (section, level, active);
CREATE INDEX iq_questions_section_active_idx ON public.iq_questions (section, active);

CREATE TABLE public.iq_players (
  user_id uuid PRIMARY KEY,
  display_name text NOT NULL,
  country text NOT NULL DEFAULT '',
  show_on_leaderboard boolean NOT NULL DEFAULT true,
  total_points integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.iq_players TO authenticated;
GRANT ALL ON public.iq_players TO service_role;
ALTER TABLE public.iq_players ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own iq player"
ON public.iq_players FOR SELECT TO authenticated
USING ((select auth.uid()) = user_id);

CREATE INDEX iq_players_leaderboard_idx ON public.iq_players (show_on_leaderboard, total_points DESC);

CREATE TRIGGER update_iq_players_updated_at
BEFORE UPDATE ON public.iq_players
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.iq_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  section text NOT NULL CHECK (section IN ('general', 'math', 'biology', 'chemistry', 'physics', 'economics')),
  level integer NOT NULL DEFAULT 1 CHECK (level >= 1),
  consecutive_passes integer NOT NULL DEFAULT 0 CHECK (consecutive_passes >= 0),
  rounds_completed integer NOT NULL DEFAULT 0 CHECK (rounds_completed >= 0),
  total_correct integer NOT NULL DEFAULT 0 CHECK (total_correct >= 0),
  total_answered integer NOT NULL DEFAULT 0 CHECK (total_answered >= 0),
  points integer NOT NULL DEFAULT 0 CHECK (points >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, section)
);

GRANT SELECT ON public.iq_progress TO authenticated;
GRANT ALL ON public.iq_progress TO service_role;
ALTER TABLE public.iq_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own iq progress"
ON public.iq_progress FOR SELECT TO authenticated
USING ((select auth.uid()) = user_id);

CREATE INDEX iq_progress_user_id_idx ON public.iq_progress (user_id);
CREATE INDEX iq_progress_section_points_idx ON public.iq_progress (section, points DESC);

CREATE TRIGGER update_iq_progress_updated_at
BEFORE UPDATE ON public.iq_progress
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.iq_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  question_id uuid NOT NULL REFERENCES public.iq_questions(id) ON DELETE CASCADE,
  section text NOT NULL CHECK (section IN ('general', 'math', 'biology', 'chemistry', 'physics', 'economics')),
  level integer NOT NULL CHECK (level >= 1),
  seen_at timestamptz NOT NULL,
  answered_at timestamptz NOT NULL DEFAULT now(),
  time_spent_ms integer NOT NULL CHECK (time_spent_ms >= 0),
  choice integer NOT NULL CHECK (choice >= 0 AND choice <= 3),
  correct boolean NOT NULL,
  points integer NOT NULL DEFAULT 0 CHECK (points >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.iq_attempts TO authenticated;
GRANT ALL ON public.iq_attempts TO service_role;
ALTER TABLE public.iq_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own iq attempts"
ON public.iq_attempts FOR SELECT TO authenticated
USING ((select auth.uid()) = user_id);

CREATE INDEX iq_attempts_user_created_idx ON public.iq_attempts (user_id, created_at DESC);
CREATE INDEX iq_attempts_user_question_idx ON public.iq_attempts (user_id, question_id);
CREATE INDEX iq_attempts_question_id_idx ON public.iq_attempts (question_id);
CREATE INDEX iq_attempts_created_at_idx ON public.iq_attempts (created_at DESC);

CREATE TABLE public.iq_question_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  question_id uuid NOT NULL REFERENCES public.iq_questions(id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, question_id)
);

GRANT SELECT ON public.iq_question_reports TO authenticated;
GRANT ALL ON public.iq_question_reports TO service_role;
ALTER TABLE public.iq_question_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own iq reports"
ON public.iq_question_reports FOR SELECT TO authenticated
USING ((select auth.uid()) = user_id);

CREATE INDEX iq_question_reports_question_id_idx ON public.iq_question_reports (question_id);

-- Starter checked question bank (10 per section, very gentle early levels)
INSERT INTO public.iq_questions (section, level, difficulty, prompt, choices, correct_index, explanation, source) VALUES
-- GENERAL IQ (10)
('general', 1, 1, 'What number comes next in the sequence: 2, 4, 6, 8, ?', '["9","10","11","12"]'::jsonb, 1, 'Each number increases by 2, so 8 + 2 = 10.', 'bank'),
('general', 1, 1, 'Which word does not belong with the others?', '["Apple","Banana","Carrot","Mango"]'::jsonb, 2, 'Carrot is a root vegetable; the other three are fruits.', 'bank'),
('general', 1, 1, 'Book is to Reading as Fork is to what?', '["Writing","Eating","Sleeping","Running"]'::jsonb, 1, 'A book is used for reading, and a fork is used for eating.', 'bank'),
('general', 1, 2, 'What comes next: 5, 10, 15, 20, ?', '["22","24","25","30"]'::jsonb, 2, 'The pattern adds 5 each step: 20 + 5 = 25.', 'bank'),
('general', 1, 2, 'If all roses are flowers, and some flowers fade quickly, can we be sure that all roses fade quickly?', '["Yes","No","Only red roses","Only in winter"]'::jsonb, 1, 'Only some flowers fade quickly, so roses might not be among them.', 'bank'),
('general', 1, 2, 'What letter comes next in the pattern: A, C, E, G, ?', '["H","I","J","K"]'::jsonb, 1, 'Each step skips one letter in the alphabet, so after G comes I.', 'bank'),
('general', 1, 3, 'Amina is taller than Kwame. Kwame is taller than Tunde. Who is the shortest?', '["Amina","Kwame","Tunde","Cannot be determined"]'::jsonb, 2, 'Since Amina > Kwame > Tunde, Tunde is the shortest.', 'bank'),
('general', 1, 3, 'What number comes next: 1, 2, 4, 8, 16, ?', '["24","30","32","36"]'::jsonb, 2, 'Each number doubles the previous one: 16 × 2 = 32.', 'bank'),
('general', 1, 3, 'Find the missing number: 3, 6, 12, 24, ?', '["36","42","48","50"]'::jsonb, 2, 'Each term is multiplied by 2: 24 × 2 = 48.', 'bank'),
('general', 1, 4, 'If today is Tuesday, what day will it be in 9 days?', '["Wednesday","Thursday","Friday","Saturday"]'::jsonb, 1, '7 days from Tuesday is Tuesday again; 2 more days makes Thursday.', 'bank'),

-- MATH ABILITY (10)
('math', 1, 1, 'What is 14 + 23?', '["35","37","39","41"]'::jsonb, 1, '14 + 20 = 34, and 34 + 3 = 37.', 'bank'),
('math', 1, 1, 'What is 50 - 18?', '["28","32","34","38"]'::jsonb, 1, '50 - 10 = 40, and 40 - 8 = 32.', 'bank'),
('math', 1, 1, 'What is 7 × 8?', '["54","56","58","64"]'::jsonb, 1, '7 groups of 8 equals 56.', 'bank'),
('math', 1, 2, 'What is 72 ÷ 9?', '["6","7","8","9"]'::jsonb, 2, '9 × 8 = 72, so 72 ÷ 9 = 8.', 'bank'),
('math', 1, 2, 'A notebook costs 4 dollars. How much do 6 notebooks cost?', '["20","22","24","28"]'::jsonb, 2, '6 × 4 = 24 dollars.', 'bank'),
('math', 1, 2, 'What is half of 86?', '["42","43","44","46"]'::jsonb, 1, '80 ÷ 2 = 40 and 6 ÷ 2 = 3, so 40 + 3 = 43.', 'bank'),
('math', 1, 3, 'If x + 9 = 21, what is x?', '["10","11","12","13"]'::jsonb, 2, 'Subtract 9 from both sides: 21 - 9 = 12.', 'bank'),
('math', 1, 3, 'What is 25% of 80?', '["15","20","25","30"]'::jsonb, 1, '25% is one quarter, and 80 ÷ 4 = 20.', 'bank'),
('math', 1, 3, 'A rectangle is 9 m long and 4 m wide. What is its area?', '["13 sq m","26 sq m","36 sq m","40 sq m"]'::jsonb, 2, 'Area of a rectangle = length × width = 9 × 4 = 36 sq m.', 'bank'),
('math', 1, 4, 'What is 3² + 4²?', '["14","24","25","49"]'::jsonb, 2, '3² = 9 and 4² = 16; 9 + 16 = 25.', 'bank'),

-- BIOLOGY (10)
('biology', 1, 1, 'Which organ pumps blood through the human body?', '["Lungs","Heart","Liver","Stomach"]'::jsonb, 1, 'The heart is a muscular pump that circulates blood around the body.', 'bank'),
('biology', 1, 1, 'What gas do plants mainly take in from the air to make food?', '["Oxygen","Carbon dioxide","Nitrogen","Helium"]'::jsonb, 1, 'During photosynthesis, plants absorb carbon dioxide and release oxygen.', 'bank'),
('biology', 1, 1, 'What is the basic building block of all living things?', '["Atom","Cell","Bone","Leaf"]'::jsonb, 1, 'All living organisms are made of one or more cells.', 'bank'),
('biology', 1, 2, 'Which part of a plant absorbs water and minerals from the soil?', '["Flower","Stem","Roots","Petals"]'::jsonb, 2, 'Roots anchor the plant and absorb water and nutrients from soil.', 'bank'),
('biology', 1, 2, 'What process do green plants use to turn sunlight into chemical energy?', '["Digestion","Photosynthesis","Evaporation","Fermentation"]'::jsonb, 1, 'Photosynthesis converts light, water, and carbon dioxide into glucose and oxygen.', 'bank'),
('biology', 1, 2, 'Which blood cells help the body fight infections?', '["Red blood cells","White blood cells","Platelets","Plasma"]'::jsonb, 1, 'White blood cells are part of the immune system and defend against germs.', 'bank'),
('biology', 1, 3, 'Where is most genetic information (DNA) stored in a human cell?', '["Cell wall","Nucleus","Vacuole","Ribosome"]'::jsonb, 1, 'In eukaryotic cells like human cells, DNA is housed inside the nucleus.', 'bank'),
('biology', 1, 3, 'Which organ filters waste from the blood to produce urine?', '["Heart","Kidneys","Spleen","Pancreas"]'::jsonb, 1, 'The kidneys filter waste products and excess water from blood.', 'bank'),
('biology', 1, 3, 'An animal that eats only plants is called a what?', '["Carnivore","Herbivore","Omnivore","Decomposer"]'::jsonb, 1, 'Herbivores feed exclusively on plant material.', 'bank'),
('biology', 1, 4, 'Which cell structure is known for producing most of the cell''s usable energy (ATP)?', '["Mitochondrion","Golgi body","Lysosome","Membrane"]'::jsonb, 0, 'Mitochondria carry out cellular respiration to generate ATP.', 'bank'),

-- CHEMISTRY (10)
('chemistry', 1, 1, 'What is the chemical formula for water?', '["CO2","H2O","O2","NaCl"]'::jsonb, 1, 'Each water molecule has two hydrogen atoms and one oxygen atom: H2O.', 'bank'),
('chemistry', 1, 1, 'Which state of matter has a fixed volume but takes the shape of its container?', '["Solid","Liquid","Gas","Plasma"]'::jsonb, 1, 'Liquids keep their volume while flowing to match their container.', 'bank'),
('chemistry', 1, 1, 'What is the chemical symbol for oxygen?', '["Ox","O","Og","Om"]'::jsonb, 1, 'Oxygen is represented by the symbol O on the periodic table.', 'bank'),
('chemistry', 1, 2, 'What happens to liquid water when it is cooled to 0°C at standard pressure?', '["It boils","It freezes","It evaporates instantly","It turns to plasma"]'::jsonb, 1, '0°C is the freezing point of pure water at standard atmospheric pressure.', 'bank'),
('chemistry', 1, 2, 'Table salt is made of sodium and which other element?', '["Carbon","Chlorine","Calcium","Copper"]'::jsonb, 1, 'Table salt is sodium chloride (NaCl).', 'bank'),
('chemistry', 1, 2, 'Which gas makes up about 78% of Earth''s atmosphere?', '["Oxygen","Nitrogen","Carbon dioxide","Hydrogen"]'::jsonb, 1, 'Earth''s air is roughly 78% nitrogen and 21% oxygen.', 'bank'),
('chemistry', 1, 3, 'On the pH scale, a value of 7 represents what?', '["A strong acid","Neutral","A strong base","A gas"]'::jsonb, 1, 'pH 7 is neutral; below 7 is acidic and above 7 is basic.', 'bank'),
('chemistry', 1, 3, 'Which particle in an atom has a negative electrical charge?', '["Proton","Neutron","Electron","Nucleus"]'::jsonb, 2, 'Electrons carry a negative charge, protons are positive, and neutrons are neutral.', 'bank'),
('chemistry', 1, 3, 'What is the chemical symbol for gold?', '["Go","Gd","Au","Ag"]'::jsonb, 2, 'Au comes from the Latin word aurum, meaning gold.', 'bank'),
('chemistry', 1, 4, 'When iron reacts with oxygen and moisture over time, what forms?', '["Salt","Rust","Sugar","Chalk"]'::jsonb, 1, 'Iron oxidizes in the presence of oxygen and water to form iron oxide (rust).', 'bank'),

-- PHYSICS (10)
('physics', 1, 1, 'What force pulls objects toward the Earth?', '["Magnetism","Gravity","Friction","Electricity"]'::jsonb, 1, 'Gravity is the attractive force between masses such as Earth and objects on it.', 'bank'),
('physics', 1, 1, 'What is the standard unit of length in the metric system?', '["Liter","Gram","Meter","Second"]'::jsonb, 2, 'The meter (m) is the SI base unit of length.', 'bank'),
('physics', 1, 1, 'If a car travels 60 km in 1 hour, how far does it travel in 2 hours at the same speed?', '["90 km","100 km","120 km","180 km"]'::jsonb, 2, 'Distance = speed × time = 60 km/h × 2 h = 120 km.', 'bank'),
('physics', 1, 2, 'Which force slows down a ball rolling across grass?', '["Friction","Gravity","Buoyancy","Light"]'::jsonb, 0, 'Friction resists motion between two surfaces in contact.', 'bank'),
('physics', 1, 2, 'Which travels faster in air: light or sound?', '["Sound","Light","They travel at the same speed","Neither travels in air"]'::jsonb, 1, 'Light travels about 300,000 km/s, vastly faster than sound (~343 m/s).', 'bank'),
('physics', 1, 2, 'What kind of energy does a moving bicycle have because of its motion?', '["Kinetic energy","Chemical energy","Nuclear energy","Sound energy"]'::jsonb, 0, 'Kinetic energy is the energy of motion.', 'bank'),
('physics', 1, 3, 'Which material is the best conductor of electricity?', '["Rubber","Wood","Copper","Glass"]'::jsonb, 2, 'Metals like copper allow electric charge to flow easily.', 'bank'),
('physics', 1, 3, 'What is the SI unit of force?', '["Joule","Watt","Newton","Volt"]'::jsonb, 2, 'Force is measured in newtons (N).', 'bank'),
('physics', 1, 3, 'When you push a wall and the wall pushes back equally, which law of motion is shown?', '["Newton''s first law","Newton''s second law","Newton''s third law","Law of reflection"]'::jsonb, 2, 'Newton''s third law states that every action has an equal and opposite reaction.', 'bank'),
('physics', 1, 4, 'If a force of 10 N acts on a 2 kg object with no friction, what is its acceleration?', '["2 m/s²","5 m/s²","12 m/s²","20 m/s²"]'::jsonb, 1, 'Using F = m × a, a = F / m = 10 / 2 = 5 m/s².', 'bank'),

-- ECONOMICS (10)
('economics', 1, 1, 'When many people want to buy a limited product, what usually happens to its price?', '["It rises","It falls to zero","It never changes","It becomes illegal"]'::jsonb, 0, 'Higher demand relative to limited supply tends to push prices up.', 'bank'),
('economics', 1, 1, 'What do we call money set aside today to use in the future?', '["Debt","Savings","Tax","Inflation"]'::jsonb, 1, 'Savings are income not spent immediately so it can be used later.', 'bank'),
('economics', 1, 1, 'A person who buys goods or services for personal use is called a what?', '["Producer","Consumer","Regulator","Importer"]'::jsonb, 1, 'Consumers purchase goods and services for their own use.', 'bank'),
('economics', 1, 2, 'If you have $10 and can buy either a book or a meal, and you choose the book, what is the meal called?', '["Profit","Opportunity cost","Revenue","Dividend"]'::jsonb, 1, 'Opportunity cost is the value of the next best alternative you give up.', 'bank'),
('economics', 1, 2, 'What is a general rise in prices across an economy over time called?', '["Deflation","Inflation","Recession","Surplus"]'::jsonb, 1, 'Inflation means the average price level rises and each unit of money buys less.', 'bank'),
('economics', 1, 2, 'A baker sells bread for $120 in a day and spent $80 on ingredients and costs. What is the profit?', '["$20","$40","$80","$200"]'::jsonb, 1, 'Profit = revenue - costs = $120 - $80 = $40.', 'bank'),
('economics', 1, 3, 'What is the fee paid for borrowing money, or earned for saving it in a bank?', '["Tariff","Interest","Quota","Subsidy"]'::jsonb, 1, 'Interest is the cost of borrowing money or the return earned on deposits.', 'bank'),
('economics', 1, 3, 'When a country sells goods made locally to buyers in another country, those goods are called what?', '["Imports","Exports","Taxes","Grants"]'::jsonb, 1, 'Exports are goods and services sold to foreign buyers.', 'bank'),
('economics', 1, 3, 'What is a market where only one seller controls the entire supply of a product?', '["Competition","Monopoly","Barter","Cooperative"]'::jsonb, 1, 'A monopoly exists when a single seller dominates a market.', 'bank'),
('economics', 1, 4, 'What does GDP measure for a country over a given period?', '["Total population","Total value of final goods and services produced","Total government debt","Average rainfall"]'::jsonb, 1, 'Gross Domestic Product (GDP) measures the total value of final goods and services produced within a country.', 'bank');