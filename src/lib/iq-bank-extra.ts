import type { IqSectionId } from "./iq-levels";

/** Highest level covered by the checked (non-AI) question bank. */
export const CHECKED_BANK_TOP_LEVEL = 50;

export interface CheckedQuestionRow {
  section: IqSectionId;
  level: number;
  bank_variant: number;
  difficulty: number;
  prompt: string;
  choices: string[];
  correct_index: number;
  explanation: string;
  source: "bank";
  reference: string;
  topic: string;
  chain_id: string | null;
  chain_step: number | null;
}

type Item = [prompt: string, choices: string[], explanation: string];

function numChoices(x: number, unit = ""): string[] {
  const d = Math.max(1, Math.floor(Math.abs(x) / 10) || 1);
  const c = [x + d, x - d > 0 ? x - d : x + 3 * d, x, x + 2 * d];
  return c.map((v) => `${v}${unit}`);
}

function txtChoices(correct: string, wrong: string[]): string[] {
  const w: string[] = [];
  for (const x of [...wrong, "none of these", "cannot tell", "all of these"]) {
    if (x !== correct && !w.includes(x)) w.push(x);
  }
  return [w[0] ?? "", w[1] ?? "", correct, w[2] ?? ""];
}

function chainRows(
  section: IqSectionId,
  level: number,
  group: number,
  reference: string,
  topic: string,
  steps: Item[],
): CheckedQuestionRow[] {
  const chainId = `${section}-${level}-${group}`;
  return steps.map(([prompt, choices, explanation], i) => ({
    section,
    level,
    bank_variant: 21 + group * 3 + i,
    difficulty: 1 + Math.floor((level - 1) / 10),
    prompt,
    choices,
    correct_index: 2,
    explanation,
    source: "bank",
    reference,
    topic,
    chain_id: chainId,
    chain_step: i + 1,
  }));
}

function chainsFor(section: IqSectionId, l: number): CheckedQuestionRow[] {
  const n = l + 1;
  switch (section) {
    case "math": {
      const s = n + 1;
      const t = 6 * n;
      const r = n + 1;
      return [
        ...chainRows(section, l, 0, "OpenStax Prealgebra 2e, ch. 9 (Area)", "area scaling", [
          [`A square garden has sides of ${s} m. What is its area?`, numChoices(s * s, " m²"), `Area = side × side = ${s} × ${s} = ${s * s} m².`],
          [`Each side of the same garden is doubled to ${2 * s} m. What is the new area?`, numChoices(4 * s * s, " m²"), `${2 * s} × ${2 * s} = ${4 * s * s} m².`],
          ["When every side of a square doubles, how many times bigger does the area become?", txtChoices("4 times", ["2 times", "3 times", "8 times"]), "The idea: area grows with the square of length, so doubling sides gives 2 × 2 = 4 times the area."],
        ]),
        ...chainRows(section, l, 1, "OpenStax Prealgebra 2e, ch. 6 (Rates)", "rates", [
          [`One tap fills a ${t * r} litre tank at ${r} litres per minute. How many minutes does it take?`, numChoices(t, " min"), `Time = amount ÷ rate = ${t * r} ÷ ${r} = ${t} minutes.`],
          ["A second identical tap is opened too. How long does filling take now?", numChoices(t / 2, " min"), `Twice the rate means half the time: ${t} ÷ 2 = ${t / 2} minutes.`],
          ["With three identical taps, how long does it take?", numChoices(t / 3, " min"), `The idea: time is inversely proportional to rate — 3 taps take a third of the time, ${t / 3} minutes.`],
        ]),
      ];
    }
    case "biology": {
      const s = 1 + ((l - 1) % 6);
      const N = 10 * n;
      return [
        ...chainRows(section, l, 0, "OpenStax Biology 2e, ch. 4.1 (Cell size)", "surface area to volume", [
          [`Model a cell as a cube with sides of ${s} units. What is its surface area?`, numChoices(6 * s * s, " units²"), `A cube has 6 faces of ${s}×${s}: 6 × ${s * s} = ${6 * s * s} units².`],
          ["What is the volume of the same cube cell?", numChoices(s ** 3, " units³"), `Volume = ${s}×${s}×${s} = ${s ** 3} units³.`],
          ["As a cell grows larger, what happens to its surface area compared with its volume?", txtChoices("Surface area grows more slowly than volume", ["Surface area grows faster than volume", "They always grow equally", "Volume stays the same"]), "The idea: volume grows with the cube of size but surface with the square, so big cells have less surface per unit of volume to exchange nutrients — one reason cells stay small."],
        ]),
        ...chainRows(section, l, 1, "OpenStax Biology 2e, ch. 45.2 (Population growth)", "exponential growth", [
          [`A bacteria culture starts with ${N} cells and doubles every 20 minutes. How many cells after 20 minutes?`, numChoices(2 * N), `One doubling: ${N} × 2 = ${2 * N}.`],
          ["How many cells after 1 hour?", numChoices(8 * N), `1 hour = 3 doublings: ${N} × 2 × 2 × 2 = ${8 * N}.`],
          ["How many cells after 2 hours?", numChoices(64 * N), `The idea: 6 doublings multiply by 2⁶ = 64, giving ${64 * N}. Exponential growth speeds up dramatically over time.`],
        ]),
      ];
    }
    case "chemistry":
      return [
        ...chainRows(section, l, 0, "OpenStax Chemistry 2e, ch. 3.1 (The mole)", "moles", [
          [`Water (H₂O) has a molar mass of 18 g/mol. How many moles are in ${18 * n} g of water?`, numChoices(n, " mol"), `Moles = mass ÷ molar mass = ${18 * n} ÷ 18 = ${n} mol.`],
          ["Each water molecule has 2 hydrogen atoms. How many moles of hydrogen atoms are in that water?", numChoices(2 * n, " mol"), `2 × ${n} = ${2 * n} mol of H atoms.`],
          ["A hydrogen atom has a molar mass of about 1 g/mol. What mass of hydrogen is in the water?", numChoices(2 * n, " g"), `The idea: moles connect counts to mass — ${2 * n} mol × 1 g/mol = ${2 * n} g.`],
        ]),
        ...chainRows(section, l, 1, "OpenStax Chemistry 2e, ch. 3.3 (Dilution)", "dilution", [
          [`1 L of salt solution has a concentration of ${4 * n} mol/L. Water is added to make 2 L. What is the new concentration?`, numChoices(2 * n, " mol/L"), `Same salt in twice the volume: ${4 * n} ÷ 2 = ${2 * n} mol/L.`],
          ["More water is added to make 4 L in total. What is the concentration now?", numChoices(n, " mol/L"), `${4 * n} mol spread over 4 L = ${n} mol/L.`],
          ["How many moles of salt are in the final 4 L?", numChoices(4 * n, " mol"), `The idea: dilution changes concentration, never the amount of solute — still ${4 * n} mol.`],
        ]),
      ];
    case "physics": {
      const a = 1 + (l % 5);
      const t = 2 * (1 + (l % 4));
      const m = n;
      const h = 5 * (1 + (l % 3));
      const E = m * 10 * h;
      return [
        ...chainRows(section, l, 0, "OpenStax College Physics, ch. 2.5 (Constant acceleration)", "acceleration", [
          [`A cart starts at rest and accelerates at ${a} m/s² for ${t} s. What is its final speed?`, numChoices(a * t, " m/s"), `v = a × t = ${a} × ${t} = ${a * t} m/s.`],
          ["How far did it travel in that time?", numChoices((a * t * t) / 2, " m"), `d = ½ × a × t² = ½ × ${a} × ${t * t} = ${(a * t * t) / 2} m.`],
          ["If it accelerated for twice as long, how many times farther would it travel?", txtChoices("4 times", ["2 times", "3 times", "Same distance"]), "The idea: distance from rest grows with time squared, so double the time gives 4 times the distance."],
        ]),
        ...chainRows(section, l, 1, "OpenStax College Physics, ch. 7.3–7.7 (Energy & power)", "energy", [
          [`A ${m} kg bag is lifted ${h} m. Using g = 10 m/s², how much potential energy does it gain?`, numChoices(E, " J"), `PE = m × g × h = ${m} × 10 × ${h} = ${E} J.`],
          ["The lift took 5 seconds. What was the average power?", numChoices(E / 5, " W"), `Power = energy ÷ time = ${E} ÷ 5 = ${E / 5} W.`],
          ["How much energy would lifting it twice as high need?", numChoices(2 * E, " J"), `The idea: PE is proportional to height, so double the height needs double the energy: ${2 * E} J.`],
        ]),
      ];
    }
    case "economics": {
      const p = n;
      const q = 20 + 2 * l;
      const up = (p + 1) * (q - 2) > p * q;
      const P = 100 * n;
      return [
        ...chainRows(section, l, 0, "OpenStax Principles of Economics 3e, ch. 5 (Elasticity)", "price and revenue", [
          [`A trader sells ${q} loaves a day at ${p} coins each. What is daily revenue?`, numChoices(p * q), `Revenue = price × quantity = ${p} × ${q} = ${p * q}.`],
          [`The price rises to ${p + 1} coins and sales fall to ${q - 2} loaves. What is the new revenue?`, numChoices((p + 1) * (q - 2)), `${p + 1} × ${q - 2} = ${(p + 1) * (q - 2)}.`],
          ["What happened to revenue after the price rise?", txtChoices(up ? "It rose" : "It fell", [up ? "It fell" : "It rose", "It stayed exactly the same", "It became zero"]), "The idea: a price rise increases revenue only when buyers cut back by a smaller proportion than the price rises (inelastic demand)."],
        ]),
        ...chainRows(section, l, 1, "OpenStax Principles of Economics 3e, ch. 17 (Interest)", "interest", [
          [`You save ${P} coins at 10% simple interest per year. How much interest do you earn in year one?`, numChoices(P / 10), `10% of ${P} = ${P / 10}.`],
          ["With simple interest, how much do you have after 2 years?", numChoices(P + 2 * (P / 10)), `${P} + 2 × ${P / 10} = ${P + 2 * (P / 10)}.`],
          ["With 10% compound interest instead, how much after 2 years?", numChoices((P * 121) / 100), `The idea: compounding earns interest on interest: ${P} × 1.1 × 1.1 = ${(P * 121) / 100}, slightly more than simple interest.`],
        ]),
      ];
    }
    case "general": {
      const a0 = n;
      const d = 2 + (l % 5);
      const b = 8 + l;
      const x = 3 + (l % 7);
      const z = 5;
      return [
        ...chainRows(section, l, 0, "Standard number-series reasoning", "sequences", [
          [`What comes next: ${a0}, ${a0 + d}, ${a0 + 2 * d}, ${a0 + 3 * d}, ?`, numChoices(a0 + 4 * d), `Each step adds ${d}: ${a0 + 4 * d}.`],
          ["What is the 10th number in the same sequence?", numChoices(a0 + 9 * d), `Start at ${a0} and add ${d} nine times: ${a0 + 9 * d}.`],
          ["Which rule gives the nth number?", txtChoices(`${a0} + (n − 1) × ${d}`, [`${a0} × n`, `${a0} + n × ${d}`, `${d} × n − ${a0}`]), "The idea: an arithmetic sequence is the first term plus (n − 1) steps."],
        ]),
        ...chainRows(section, l, 1, "Standard logical reasoning", "age puzzles", [
          [`Kofi is ${x} years older than Ada. Ada is ${b}. How old is Kofi?`, numChoices(b + x), `${b} + ${x} = ${b + x}.`],
          [`What will their combined age be in ${z} years?`, numChoices(2 * b + x + 2 * z), `(${b}+${z}) + (${b + x}+${z}) = ${2 * b + x + 2 * z}.`],
          [`In ${z * 4} years, how many years older will Kofi be than Ada?`, numChoices(x), `The idea: both age at the same rate, so the gap stays ${x} years forever.`],
        ]),
      ];
    }
    case "english": {
      const nm = NAMES[l % 10] ?? "Amina";
      let a = 10 + l;
      const g = 2 + (l % 4);
      let rest = a - g;
      if (rest % 2) {
        a += 1;
        rest += 1;
      }
      const psg = `Read: “${nm} picked ${a} mangoes. ${nm} gave ${g} to a neighbour, then sold half of the rest at the market.”`;
      const root = ROOTS[l % 10] ?? ROOTS[0]!;
      const [rt, neg, noun, adv] = root;
      return [
        ...chainRows(section, l, 0, "Reading comprehension practice (original passage)", "reading", [
          [`${psg} How many mangoes did ${nm} have after giving some away?`, numChoices(rest), `${a} − ${g} = ${rest}.`],
          [`${psg} How many mangoes did ${nm} sell?`, numChoices(rest / 2), `Half of ${rest} is ${rest / 2}.`],
          [`${psg} In this passage, what does “the rest” mean?`, txtChoices("The mangoes that were left", ["All the mangoes that were picked", "The neighbour's mangoes", "A time to relax"]), "The idea: context shows “the rest” means what remained — the same word can mean different things in different sentences."],
        ]),
        ...chainRows(section, l, 1, "OpenStax Writing Guide with Handbook (word formation)", "word building", [
          [`Which word means the opposite of “${rt}”?`, txtChoices(neg, [ROOTS[(l + 1) % 10]?.[1] ?? "", `${rt}ful`, `${rt}er`]), `Adding a prefix makes “${neg}”.`],
          [`Which is the noun form of “${rt}” (the name of the quality)?`, txtChoices(noun, [adv, neg, ROOTS[(l + 2) % 10]?.[2] ?? ""]), `“${noun}” names the quality.`],
          [`Complete: She smiled ___ at the visitors. (from “${rt}”)`, txtChoices(adv, [noun, neg, rt]), `The idea: many adverbs add -ly to describe how something is done: “${adv}”.`],
        ]),
      ];
    }
  }
}

type Triple = readonly [word: string, synonym: string, antonym: string];
const TIERS: Triple[][] = [
  [["big","large","small"],["happy","glad","sad"],["fast","quick","slow"],["begin","start","finish"],["easy","simple","hard"],["shut","close","open"],["rich","wealthy","poor"],["brave","bold","afraid"],["tiny","small","huge"],["smart","clever","foolish"],["old","ancient","new"],["loud","noisy","quiet"],["angry","cross","calm"],["wet","damp","dry"],["give","offer","take"],["near","close","far"]],
  [["ancient","old","modern"],["generous","giving","selfish"],["rapid","swift","sluggish"],["expand","enlarge","shrink"],["victory","win","defeat"],["permit","allow","forbid"],["strong","sturdy","fragile"],["accept","receive","refuse"],["arrive","reach","depart"],["abundant","plentiful","scarce"],["ascend","climb","descend"],["polite","courteous","rude"],["bold","daring","timid"],["honest","truthful","deceitful"],["increase","raise","reduce"],["vacant","empty","occupied"]],
  [["diligent","hardworking","lazy"],["candid","frank","evasive"],["benevolent","kind","cruel"],["meagre","scanty","ample"],["transparent","clear","opaque"],["concise","brief","wordy"],["obscure","unclear","obvious"],["hostile","unfriendly","welcoming"],["prudent","wise","reckless"],["elated","joyful","dejected"],["frugal","thrifty","wasteful"],["lucid","clear","confused"],["feeble","weak","robust"],["tranquil","peaceful","turbulent"],["reluctant","unwilling","eager"],["praise","commend","criticise"]],
  [["ephemeral","short-lived","permanent"],["loquacious","talkative","taciturn"],["ubiquitous","everywhere","rare"],["pragmatic","practical","idealistic"],["meticulous","careful","careless"],["innocuous","harmless","harmful"],["lethargic","sluggish","energetic"],["amiable","friendly","hostile"],["tenacious","persistent","yielding"],["augment","increase","diminish"],["candour","honesty","deceit"],["arduous","difficult","effortless"],["cordial","warm","frosty"],["adversity","hardship","prosperity"],["verbose","wordy","succinct"],["novice","beginner","expert"]],
  [["obfuscate","confuse","clarify"],["magnanimous","generous","petty"],["sagacious","wise","foolish"],["ameliorate","improve","worsen"],["intransigent","stubborn","flexible"],["perfunctory","careless","thorough"],["laconic","brief","verbose"],["venerate","revere","despise"],["ostentatious","showy","modest"],["recalcitrant","defiant","obedient"],["equanimity","composure","agitation"],["exacerbate","aggravate","soothe"],["fastidious","fussy","slovenly"],["garrulous","chatty","reticent"],["insipid","bland","flavourful"],["acrimonious","bitter","amicable"]],
];
const GRAMMAR: [string, string, string[]][] = [
  ["She ___ to school every day.", "walks", ["walk", "walking", "walked to"]],
  ["They ___ playing football now.", "are", ["is", "am", "be"]],
  ["I have ___ apple.", "an", ["a", "the two", "some a"]],
  ["He ___ his homework yesterday.", "finished", ["finish", "finishes", "finishing"]],
  ["The children ___ happy.", "were", ["was", "is", "be"]],
  ["Neither the teacher nor the students ___ late.", "were", ["was", "is", "be"]],
  ["If I ___ you, I would study.", "were", ["was", "am", "be"]],
  ["By next year, she ___ graduated.", "will have", ["has", "had", "will"]],
  ["Each of the boys ___ a book.", "has", ["have", "are having", "were"]],
  ["This is the girl ___ won the race.", "who", ["which", "whom", "whose"]],
  ["He is taller ___ his brother.", "than", ["then", "that", "from"]],
  ["We arrived ___ Monday.", "on", ["in", "at", "by the"]],
];
const ROOTS: [string, string, string, string][] = [
  ["happy","unhappy","happiness","happily"],["kind","unkind","kindness","kindly"],["care","careless","carefulness","carefully"],["honest","dishonest","honesty","honestly"],["agree","disagree","agreement","agreeably"],["possible","impossible","possibility","possibly"],["patient","impatient","patience","patiently"],["fair","unfair","fairness","fairly"],["polite","impolite","politeness","politely"],["legal","illegal","legality","legally"],
];
const NAMES = ["Amina","Kwame","Zawadi","Tunde","Lerato","Chidi","Nia","Jabari","Ayo","Imani"];
const WORDNET = "WordNet lexical database (Princeton, open licence)";

function englishSingles(l: number): CheckedQuestionRow[] {
  const tier = TIERS[Math.min(4, Math.floor((l - 1) / 10))] ?? TIERS[0]!;
  const out: CheckedQuestionRow[] = [];
  for (let v = 1; v <= 20; v++) {
    const idx = (l - 1) * 20 + v;
    const [w, syn, ant] = tier[idx % 16]!;
    const others = tier.filter((t) => t[0] !== w);
    const o = (i: number) => others[(idx + i) % 15]!;
    const base = { section: "english" as const, level: l, bank_variant: v, difficulty: 1 + Math.floor((l - 1) / 10), correct_index: 2, source: "bank" as const, chain_id: null, chain_step: null };
    const k = v % 4;
    if (k === 0) {
      out.push({ ...base, prompt: `Which word is closest in meaning to “${w}”?`, choices: txtChoices(syn, [o(1)[1], o(4)[1], o(9)[1], ant]), explanation: `“${w}” and “${syn}” mean nearly the same.`, reference: WORDNET, topic: "synonyms" });
    } else if (k === 1) {
      out.push({ ...base, prompt: `Which word is the opposite of “${w}”?`, choices: txtChoices(ant, [o(2)[2], o(5)[2], o(11)[2], syn]), explanation: `“${ant}” is the opposite of “${w}”.`, reference: WORDNET, topic: "antonyms" });
    } else if (k === 2) {
      const g = GRAMMAR[(idx + Math.floor((l - 1) / 10) * 3) % GRAMMAR.length]!;
      out.push({ ...base, prompt: `Choose the word that correctly completes the sentence: ${g[0]}`, choices: txtChoices(g[1], g[2]), explanation: `“${g[0].replace("___", g[1])}” is grammatically correct.`, reference: "OpenStax Writing Guide with Handbook (grammar)", topic: "grammar" });
    } else {
      const [w2, syn2, ant2] = o(0);
      out.push({ ...base, prompt: `Complete the analogy — ${w} is to ${ant} as ${w2} is to ___?`, choices: txtChoices(ant2, [syn2, o(3)[2], o(7)[1]]), explanation: `Both pairs are opposites: “${w2}” is the opposite of “${ant2}”.`, reference: WORDNET, topic: "analogies" });
    }
  }
  return out;
}

/**
 * Checked questions created in code for one section and level: English single questions
 * (variants 1–20) and two 3-step intuition chains (variants 21–26) for every section.
 * Deterministic, so seeding the same level twice yields identical rows.
 */
export function checkedExtraQuestions(section: IqSectionId, level: number): CheckedQuestionRow[] {
  const l = Math.floor(level);
  if (l < 1 || l > CHECKED_BANK_TOP_LEVEL) return [];
  return [...(section === "english" ? englishSingles(l) : []), ...chainsFor(section, l)];
}
