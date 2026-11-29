// Rule-based language helpers. These run with no API key at all.
// When a Groq key is present, lib/groq.js is tried first and these are the fallback.

const NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100
};

function clean(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9\s'-]/g, ' ').replace(/\s+/g, ' ').trim();
}

// "about forty five years" -> 45, "35" -> 35, "more than 30" -> 30
function parseNumber(text) {
  const t = clean(text);
  const digits = t.match(/\d+/);
  if (digits) return parseInt(digits[0], 10);
  let total = 0, current = 0, found = false;
  for (const w of t.split(/[\s-]+/)) {
    if (!(w in NUMBER_WORDS)) continue;
    found = true;
    const v = NUMBER_WORDS[w];
    if (v === 100) current = (current || 1) * 100;
    else current += v;
  }
  total += current;
  return found ? total : null;
}

const YES = ['yes', 'yeah', 'yep', 'yup', 'correct', 'right', 'ok', 'okay', 'sure', 'haan', 'ha', 'aam', 'aama', 'seri', 'sari', 'true', 'confirm', 'submit', 'that is right', "that's right"];
const NO = ['no', 'nope', 'wrong', 'not', 'illa', 'nahi', 'nahin', 'incorrect', 'change'];

function yesNo(text) {
  const t = ' ' + clean(text) + ' ';
  if (t.trim() === '1') return 'yes';
  if (t.trim() === '2') return 'no';
  const hasNo = NO.some(w => t.includes(' ' + w + ' '));
  const hasYes = YES.some(w => t.includes(' ' + w + ' '));
  if (hasNo && !/ not wrong /.test(t)) return 'no';
  if (hasYes) return 'yes';
  return null;
}

const INTENTS = [
  ['emergency', ['snake', 'bite', 'bitten', 'bleeding', 'blood', 'accident', 'emergency', 'ambulance', 'unconscious', 'elephant', 'attack', 'dying', 'poison', '108']],
  ['witness', ['witness', 'saakshi', 'sakshi', 'testify', 'statement for', 'give evidence']],
  ['status', ['status', 'what happened', 'where is my', 'my claim', 'update', 'when will', 'progress', 'patta come']],
  ['complaint', ['complaint', 'threat', 'beat', 'harass', 'injustice', 'guard', 'evict', 'chased', 'danger', 'cheat']],
  ['scheme', ['scheme', 'pension', 'ration', 'house', 'housing', 'yojana', 'subsidy', 'loan', 'money from government']],
  ['price', ['price', 'rate', 'sell', 'market', 'honey', 'mandi', 'how much']],
  ['health', ['doctor', 'fever', 'sick', 'health', 'hospital', 'medicine', 'pregnant', 'pain']],
  ['claim', ['land', 'claim', 'patta', 'papers', 'field', 'farm', 'title', 'forest right', 'plot']]
];
const KEYPAD_INTENTS = { '1': 'claim', '2': 'status', '3': 'witness', '4': 'emergency', '5': 'scheme', '6': 'complaint', '7': 'price' };

function intent(text) {
  const raw = String(text || '').trim();
  if (KEYPAD_INTENTS[raw]) return KEYPAD_INTENTS[raw];
  const t = ' ' + clean(text) + ' ';
  // "status of my claim" should beat the plain "claim" keyword
  for (const [name, words] of INTENTS) {
    if (words.some(w => t.includes(w))) return name;
  }
  return null;
}

// Pulls a likely name out of "my name is Lakshmi" / "I am Lakshmi" / "Lakshmi"
function extractName(text) {
  let t = String(text || '').trim().replace(/[.,!?]+$/g, '');
  // "my wife's name is Meena", "my husband is Raman", "her name is Kethi", "she is Meena"
  t = t.replace(/^(?:(?:my|his|her|our)\s+(?:wife|husband|spouse|mother|father|son|daughter)(?:'s|s)?\s+(?:name\s+)?(?:is|was)\s+)/i, '');
  t = t.replace(/^(my name is|my name's|name is|i am|i'm|this is|it is|it's|he is|his name is|her name is|she is)\s+/i, '');
  t = t.replace(/\b(and|,).*$/i, '').trim();
  const words = t.split(/\s+/).filter(Boolean).slice(0, 3);
  if (!words.length || words.join(' ').length > 40) return null;
  return words.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

const CROPS = ['ragi', 'little millet', 'millet', 'pepper', 'tea', 'coffee', 'beans', 'banana', 'paddy', 'rice', 'maize', 'cardamom', 'tapioca', 'vegetables', 'jowar', 'bajra'];
const CROP_KEYPAD = { '1': 'Ragi', '2': 'Little millet', '3': 'Pepper', '4': 'Tea', '5': 'Coffee', '6': 'Beans' };

function title(s) { return s.replace(/\b\w/g, c => c.toUpperCase()); }

function extractCrops(text) {
  const raw = String(text || '');
  const digits = raw.replace(/[^1-6]/g, '');
  if (digits && /^[\d\s,#*and]+$/i.test(raw.trim())) {
    return [...new Set(digits.split('').map(d => CROP_KEYPAD[d]).filter(Boolean))];
  }
  const t = clean(raw);
  const out = [];
  if (t.includes('little millet')) out.push('Little millet');
  for (const c of CROPS) {
    if (c === 'little millet' || c === 'millet') continue;
    if (t.includes(c)) out.push(title(c));
  }
  if (!out.includes('Little millet') && t.includes('millet')) out.push('Millet');
  // keep the order the caller said them in
  return out.sort((a, b) => t.indexOf(a.toLowerCase()) - t.indexOf(b.toLowerCase()));
}

const RELATIVES = ['wife', 'husband', 'son', 'daughter', 'brother', 'sister', 'mother', 'father', 'uncle', 'aunt', 'nephew', 'niece', 'cousin', 'grandson', 'granddaughter', 'in-law', 'in law', 'my family', 'relative'];
function isRelative(text) {
  const t = clean(text);
  if (/\bnot (a |her |his )?(relative|family)\b/.test(t)) return false;
  return RELATIVES.some(r => t.includes(r));
}

// loose text match used to compare a witness answer with the claim
function similar(a, b) {
  const x = clean(a), y = clean(b);
  if (!x || !y) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const xs = new Set(x.split(' ').filter(w => w.length > 2));
  return y.split(' ').filter(w => w.length > 2).some(w => xs.has(w));
}

module.exports = { clean, parseNumber, yesNo, intent, extractName, extractCrops, isRelative, similar, CROP_KEYPAD, KEYPAD_INTENTS };
