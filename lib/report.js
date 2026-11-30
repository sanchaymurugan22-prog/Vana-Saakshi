// Builds the plain-language report of a call from its transcript:
// what the caller wanted, what was recorded, what was corrected, the outcome and what happens next.
// Works without any AI key, so every call always has a report.

const LANGS = { en: 'English', ta: 'Tamil', hi: 'Hindi', te: 'Telugu', kn: 'Kannada', ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali', gu: 'Gujarati', or: 'Odia' };
const TOLL_FREE = '1800 425 0101';

const FIELD_OF = [
  [/full name/i, 'Name'], [/husband's or wife's/i, 'Husband / wife'], [/how many people/i, 'Family size'],
  [/which village/i, 'Village'], [/how many years/i, 'Years farmed'], [/what crops/i, 'Crops'],
  [/north side/i, 'North boundary'], [/east side/i, 'East boundary'], [/south side/i, 'South boundary'], [/west side/i, 'West boundary'],
  [/claim number/i, 'Claim number'], [/your name/i, 'Name'], [/how old/i, 'Age']
];
const fieldOf = q => { for (const [re, label] of FIELD_OF) if (re.test(q)) return label; return null; };
const isYes = t => /^\s*(yes|yeah|yep|ok|okay|correct|right|aam|ama|haan|ha)\b/i.test(t || '');
const isNo = t => /^\s*(no|nope|wrong|illai|nahi)\b/i.test(t || '');

const fmtPhone = p => { const d = String(p || '').replace(/\D/g, '').slice(-10); return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : p; };
const fmtDur = s => `${Math.floor(s / 60)} min ${s % 60} sec`;
const fmtWhen = iso => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });

// Walks the transcript: which questions were read back, confirmed or corrected.
function readBacks(transcript) {
  const out = [];
  let question = null, heard = null;
  for (const t of transcript || []) {
    if (t.who === 'ai') {
      const m = t.text.match(/(?:You said|I heard:?) (.+?)\. Is that right\?/i);
      if (m) { heard = { field: fieldOf(question || '') || 'Answer', value: m[1] }; continue; }
      const qs = t.text.split(/(?<=[.!?])\s+/).filter(s => /\?$/.test(s));
      if (qs.length) question = qs[qs.length - 1];
    } else if (t.who === 'caller' && heard) {
      out.push(Object.assign({}, heard, { confirmed: isYes(t.text), rejected: isNo(t.text) }));
      heard = null;
    }
  }
  const corrections = [];
  out.forEach((r, i) => {
    if (!r.rejected) return;
    const next = out.slice(i + 1).find(x => x.field === r.field && x.confirmed);
    if (next) corrections.push({ field: r.field, from: r.value, to: next.value });
  });
  return { items: out, confirmed: out.filter(r => r.confirmed), corrections };
}

function build(call, ctx = {}) {
  const { claim, callerName } = ctx;
  const lang = LANGS[call.language] || 'English';
  const tr = call.transcript || [];
  const rb = readBacks(tr);
  const events = tr.filter(t => t.who === 'event');
  const name = callerName || (claim && claim.claimantPhone === call.phone ? claim.form.name : null) || call.witnessName || 'The caller';
  const when = fmtWhen(call.at);
  const keypad = events.some(e => /keypad/i.test(e.text));
  const r = {
    headline: call.summary || 'Call', caller: name, language: lang,
    facts: [], corrections: rb.corrections, moments: [], outcome: '', next: [],
    stats: { questions: rb.items.length, confirmed: rb.confirmed.length, corrections: rb.corrections.length, aiTurns: tr.filter(t => t.who === 'ai').length, callerTurns: tr.filter(t => t.who === 'caller').length }
  };
  const filedHere = claim && /^Filed /.test(call.summary || '');

  if (call.kind === 'claim' && filedHere) {
    const f = claim.form, n = f.neighbours || {};
    const typeName = claim.type === 'community' ? 'community forest rights claim (Form B)' : claim.type === 'cfr' ? 'community forest resource claim (Form C)' : 'individual land claim (Form A)';
    r.summary = `${name} called the Vana Saakshi toll-free line from ${fmtPhone(call.phone)} on ${when} and spoke in ${lang}. ` +
      `${name} asked to file a land claim under the Forest Rights Act. Saathi, the voice assistant, asked ${new Set(rb.items.map(x => x.field)).size} questions and read every answer back before saving it. ` +
      (rb.corrections.length ? `${rb.corrections.length === 1 ? 'One answer was' : rb.corrections.length + ' answers were'} corrected by ${name} during the call. ` : '') +
      (keypad ? 'One answer was given on the phone keypad because it was not heard clearly. ' : '') +
      `${name} confirmed the full claim, and it was filed as ${claim.id}, sealed, and sent to the ${f.village} Forest Rights Committee. The call lasted ${fmtDur(call.durationSec)}.`;
    r.facts = [['Claim number', claim.id], ['Claim type', typeName.charAt(0).toUpperCase() + typeName.slice(1)], ['Name', f.name], ['Husband / wife', f.spouse || 'None'],
      ['Family', `${f.familySize} people`], ['Village', `${f.village}, ${f.district || ''}`.replace(/, $/, '')], ['Years farmed', `${f.years} years`],
      ['Crops', (f.crops || []).join(', ')], ['Boundaries', `North: ${n.north} · East: ${n.east} · South: ${n.south} · West: ${n.west}`]];
    r.outcome = `Claim ${claim.id} was filed and sealed. A copy of the claim number was sent by SMS.`;
  } else if (call.kind === 'witness') {
    r.summary = `${call.witnessName || name} called from ${fmtPhone(call.phone)} on ${when} to give witness for claim ${call.claimId}. Saathi told the witness only whose claim it was and where, never the answers, and recorded what they said. The statement was compared with the claim and sealed.`;
    r.outcome = call.summary || '';
  } else if (call.direction === 'out') {
    const said = (tr.find(t => t.who === 'ai') || {}).text || '';
    r.summary = `Vana Saakshi called ${name} at ${fmtPhone(call.phone)} on ${when} with an update${call.claimId ? ' on claim ' + call.claimId : ''}. The message was read out in ${lang}${/confirmed/i.test(call.summary || '') ? ' and the caller confirmed they heard it' : ''}.`;
    if (said) r.facts = [['Message', said]];
    r.outcome = (call.summary || '').replace(/^Callback: /, '');
  } else {
    const purpose = { status: 'to hear the status of a claim', scheme: 'to ask about government schemes', price: 'to hear forest produce prices', health: 'for health help', complaint: 'to make a complaint', emergency: 'for emergency help' }[call.kind] || 'for help';
    r.summary = `${name} called the Vana Saakshi line from ${fmtPhone(call.phone)} on ${when} ${purpose}, and spoke in ${lang}. ${call.summary ? call.summary + '.' : ''} The call lasted ${fmtDur(call.durationSec)}.`;
    r.outcome = call.summary || '';
  }

  r.moments = events.filter(e => !/^Incoming call/.test(e.text)).map(e => ({ text: e.text, tone: e.type || 'info' }));
  if (rb.confirmed.length) r.moments.unshift({ text: `${rb.confirmed.length} answers read back and confirmed by the caller`, tone: 'ok' });

  if (claim && claim.status === 'active') {
    if (claim.stage === 2) {
      const need = Math.max(0, 2 - (claim.witnesses || []).length);
      r.next = [`${need} village elder${need === 1 ? '' : 's'} should call ${TOLL_FREE} and give witness for ${claim.id}.`,
        `The ${claim.form.village} Forest Rights Committee will see each witness statement as it comes in.`,
        `Vana Saakshi will call ${fmtPhone(claim.claimantPhone)} as soon as there is news.`];
    } else if (claim.stage === 3) r.next = ['Officers will fix a date to visit the land.', `Vana Saakshi will call ${fmtPhone(claim.claimantPhone)} with the date.`];
    else r.next = [`The claim is with the ${['', '', '', '', 'Gram Sabha', 'Sub-Divisional Level Committee', 'District Level Committee', ''][claim.stage] || 'officers'}.`, `Vana Saakshi will call ${fmtPhone(claim.claimantPhone)} when they decide.`];
  }
  return r;
}

module.exports = { build, readBacks, LANGS };
