/* Call records: the call page (report + listen), the official sealed document, and the public check page */

const LANG_NAMES = { en: 'English', ta: 'Tamil', hi: 'Hindi', te: 'Telugu', kn: 'Kannada', ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali', gu: 'Gujarati', or: 'Odia' };
const KIND_NAMES = { claim: 'Land claim', witness: 'Witness statement', callback: 'Update call', status: 'Claim status', scheme: 'Government schemes', price: 'Forest prices', health: 'Health help', complaint: 'Complaint', emergency: 'Emergency', unknown: 'Call' };
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const offsetOf = (call, t) => t && t.at ? Math.max(0, (new Date(t.at) - new Date(call.at)) / 1000) : null;

// ---------- the official documents (standalone pages: preview, download, print, check)
const DOC_CSS = `  :root { --ink:#1B1A15; --muted:#5E5644; --label:#8A7F68; --forest:#1E3B2C; --terra:#B4471F; --paper:#FBF7EE; --sand:#F1E8D6; --line:#E2D7BF; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: #E9E1CF; color: var(--ink); font-family: Inter, 'Segoe UI', Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sheet { max-width: 820px; margin: 24px auto; background: var(--paper); box-shadow: 0 30px 60px -30px rgba(30,40,30,.45); position: relative; overflow: hidden; }
  .frame { margin: 14px; border: 2px solid var(--forest); outline: 1px solid var(--forest); outline-offset: -7px; padding: 34px 38px 26px; position: relative; }
  .water { position: absolute; right: -60px; top: 160px; width: 420px; opacity: .045; pointer-events: none; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; border-bottom: 1px solid var(--line); padding-bottom: 18px; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .brand svg { width: 52px; height: 52px; }
  .brand b { display: block; font-family: 'Instrument Serif', Georgia, serif; font-weight: 400; font-size: 30px; line-height: 1; }
  .brand b i { color: var(--terra); font-style: normal; }
  .brand span { font-size: 11px; letter-spacing: 1.6px; text-transform: uppercase; color: var(--label); }
  .docno { text-align: right; }
  .docno .k { font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: var(--terra); font-weight: 700; }
  .docno .v { font-family: ui-monospace, Menlo, monospace; font-size: 17px; font-weight: 700; margin-top: 4px; }
  .docno .s { font-size: 11px; color: var(--label); margin-top: 4px; }
  h1 { font-family: 'Instrument Serif', Georgia, serif; font-weight: 400; font-size: 38px; line-height: 1.05; margin: 22px 0 4px; }
  h1 em { color: var(--terra); }
  .lead { margin: 0 0 18px; color: var(--muted); font-size: 14px; }
  h2 { font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: var(--forest); margin: 26px 0 10px; display: flex; align-items: center; gap: 10px; }
  h2::after { content: ''; flex-grow: 1; height: 1px; background: var(--line); }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .details td { padding: 7px 0; border-bottom: 1px dashed var(--line); vertical-align: top; }
  .details td:first-child { width: 34%; color: var(--label); font-size: 12px; padding-right: 12px; }
  .details td:last-child { font-weight: 500; }
  p.sum { font-size: 14px; line-height: 1.65; margin: 0; }
  .facts { display: grid; grid-template-columns: 1fr 1fr; gap: 0 26px; font-size: 13px; }
  .facts div { padding: 7px 0; border-bottom: 1px dashed var(--line); }
  .facts span { display: block; font-size: 11px; color: var(--label); }
  .fix { margin-top: 10px; font-size: 13px; background: var(--sand); border-radius: 8px; padding: 9px 12px; }
  .fix s { color: var(--label); }
  .tx td { padding: 6px 8px; border-bottom: 1px solid #EFE6D3; vertical-align: top; line-height: 1.5; }
  .tx .tm { width: 48px; color: var(--label); font-family: ui-monospace, Menlo, monospace; font-size: 11px; padding-left: 0; }
  .tx .who { width: 104px; font-weight: 600; font-size: 12px; white-space: nowrap; }
  .tx tr.ai .who { color: var(--forest); }
  .tx tr.caller .who { color: var(--terra); }
  .tx tr.ev td { color: var(--muted); font-style: italic; font-size: 12px; background: #F6F0E2; }
  .seal { display: grid; grid-template-columns: 170px 1fr; gap: 22px; align-items: center; border: 1px solid var(--forest); border-radius: 12px; padding: 18px; background: linear-gradient(160deg, #FBF7EE, #F3ECDC); }
  .stamp { width: 160px; height: 160px; transform: rotate(-8deg); }
  .hash { font-family: ui-monospace, Menlo, monospace; font-size: 11.5px; word-break: break-all; line-height: 1.45; }
  .seal .row { padding: 5px 0; border-bottom: 1px dashed var(--line); }
  .seal .row:last-child { border: 0; }
  .seal .k { display: block; font-size: 10px; letter-spacing: 1.4px; text-transform: uppercase; color: var(--label); margin-bottom: 2px; }
  .code { font-family: ui-monospace, Menlo, monospace; font-size: 18px; font-weight: 700; letter-spacing: 1px; color: var(--forest); }
  .how { margin-top: 14px; font-size: 12.5px; line-height: 1.6; color: var(--muted); background: #F6F0E2; border-radius: 10px; padding: 12px 14px; }
  .how b { color: var(--ink); }
  .foot { margin-top: 22px; padding-top: 12px; border-top: 1px solid var(--line); display: flex; justify-content: space-between; gap: 12px; font-size: 10.5px; color: var(--label); }
  @media (max-width: 640px) {
    .sheet { margin: 0; } .frame { margin: 8px; padding: 22px 16px; }
    .head { flex-direction: column; } .docno { text-align: left; }
    h1 { font-size: 30px; } .facts { grid-template-columns: 1fr; }
    .seal { grid-template-columns: 1fr; justify-items: center; } .tx .who { width: auto; white-space: normal; }
  }
  @page { size: A4; margin: 10mm; }
  @media print { html, body { background: #fff; } .sheet { margin: 0; box-shadow: none; max-width: none; } tr { break-inside: avoid; } .seal { break-inside: avoid; } }

  .band { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 6px 0 4px; }
  .band div { background: var(--sand); border-radius: 10px; padding: 10px 12px; }
  .band span { display: block; font-size: 10px; letter-spacing: 1.2px; text-transform: uppercase; color: var(--label); }
  .band b { font-size: 14px; }
  .steps td { padding: 8px 8px 8px 0; border-bottom: 1px dashed var(--line); vertical-align: top; font-size: 12.5px; line-height: 1.5; }
  .steps td.n { width: 26px; } .steps td.s { width: 92px; font-weight: 700; } .steps td.d { width: 92px; color: var(--muted); font-size: 11.5px; }
  .dot { display: inline-flex; width: 20px; height: 20px; border-radius: 10px; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; border: 1.5px solid var(--line); color: var(--label); }
  .dot.done { background: var(--forest); border-color: var(--forest); color: #fff; } .dot.current { background: var(--terra); border-color: var(--terra); color: #fff; } .dot.rejected { background: #B42318; border-color: #B42318; color: #fff; }
  .tag { display: inline-block; font-size: 10px; letter-spacing: 1px; text-transform: uppercase; font-weight: 700; padding: 2px 7px; border-radius: 6px; margin-left: 6px; vertical-align: 1px; }
  .tag.done { background: #DDEFE3; color: #1E7A46; } .tag.current { background: #F6E1D5; color: var(--terra); } .tag.upcoming { background: #ECE5D6; color: var(--muted); } .tag.rejected { background: #FBE4E0; color: #B42318; }
  .grid2 td { padding: 7px 8px 7px 0; border-bottom: 1px dashed var(--line); font-size: 12.5px; vertical-align: top; }
  .grid2 th { text-align: left; font-size: 10px; letter-spacing: 1.2px; text-transform: uppercase; color: var(--label); font-weight: 600; padding: 0 8px 6px 0; border-bottom: 1px solid var(--line); }
  .mono { font-family: ui-monospace, Menlo, monospace; font-size: 11px; }
  .empty { font-size: 13px; color: var(--muted); font-style: italic; }
  @media (max-width: 640px) { .band { grid-template-columns: 1fr 1fr; } .steps td.d { display: none; } }
`;
const LOGO_SVG = `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55" fill="none" stroke="#1E3B2C" stroke-width="3"/><circle cx="60" cy="60" r="46" fill="none" stroke="#1E3B2C" stroke-width="1.5" stroke-dasharray="2 5" opacity=".7"/><path d="M60 20C86 38 88 72 60 98C32 72 34 38 60 20Z" fill="#B4471F"/><path d="M60 98V108" stroke="#B4471F" stroke-width="3" stroke-linecap="round"/><g fill="#FBF7EE"><rect x="44.5" y="56" width="4" height="14" rx="2"/><rect x="51.5" y="49" width="4" height="28" rx="2"/><rect x="58" y="41" width="4" height="44" rx="2"/><rect x="64.5" y="49" width="4" height="28" rx="2"/><rect x="71.5" y="56" width="4" height="14" rx="2"/></g></svg>`;

function sealStamp(sealedAt, color = '#1E3B2C') {
  const d = new Date(sealedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).toUpperCase();
  return `<svg class="stamp" viewBox="0 0 200 200" aria-label="Seal of Vana Saakshi">
    <defs><path id="ring" d="M100,100 m-74,0 a74,74 0 1,1 148,0 a74,74 0 1,1 -148,0"/></defs>
    <circle cx="100" cy="100" r="94" fill="none" stroke="${color}" stroke-width="3"/>
    <circle cx="100" cy="100" r="86" fill="none" stroke="${color}" stroke-width="1"/>
    <circle cx="100" cy="100" r="58" fill="none" stroke="${color}" stroke-width="1"/>
    <text font-family="Inter, Arial, sans-serif" font-size="12.5" font-weight="700" letter-spacing="3.1" fill="${color}"><textPath href="#ring">VANA SAAKSHI · SEALED CALL RECORD · SHA-256 · </textPath></text>
    <path d="M100 58C120 72 122 98 100 120C78 98 80 72 100 58Z" fill="#B4471F"/>
    <g fill="#FBF7EE"><rect x="89" y="86" width="3" height="10" rx="1.5"/><rect x="94" y="81" width="3" height="20" rx="1.5"/><rect x="98.5" y="75" width="3" height="32" rx="1.5"/><rect x="103" y="81" width="3" height="20" rx="1.5"/><rect x="108" y="86" width="3" height="10" rx="1.5"/></g>
    <text x="100" y="138" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" font-weight="700" letter-spacing="2" fill="${color}">SEALED</text>
    <text x="100" y="151" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="9" letter-spacing="1" fill="${color}">${d}</text>
  </svg>`;
}

VS.callDocument = (d) => {
  const { call, report: r, record: seal, record_content: rec, claim, holder } = d;
  const e = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const when = new Date(call.at).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const issued = new Date().toLocaleString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const phone = String(rec.phone);
  const callerLabel = r.caller && r.caller !== 'The caller' ? r.caller : 'Caller';
  const payload = { format: 'vana-saakshi/call-record@1', docNo: seal.docNo, code: seal.code, fingerprint: seal.fingerprint, block: seal.block, blockHash: seal.blockHash, prevHash: seal.prevHash, sealedAt: seal.sealedAt, issuedTo: holder ? holder.name : null, record: rec };
  const json = JSON.stringify(payload).replace(/</g, '\\u003c');
  let last = 0;
  const lines = rec.transcript.map((t, i) => {
    const off = offsetOf(rec, t); if (off != null) last = off;
    if (t.who === 'event') return `<tr class="ev"><td class="tm">${mmss(last)}</td><td class="who">Record</td><td data-t="${i}">${e(t.text)}</td></tr>`;
    return `<tr class="${t.who}"><td class="tm">${mmss(last)}</td><td class="who">${t.who === 'ai' ? 'Saathi (AI)' : e(callerLabel)}</td><td data-t="${i}">${e(t.text)}</td></tr>`;
  }).join('');
  const detail = [
    ['Record number', `<span data-k="docNo">${e(seal.docNo)}</span>`],
    ['Call reference', `<span data-k="id">${e(rec.id)}</span>`],
    ['Date and time', e(when)],
    ['Duration', `${Math.floor(rec.durationSec / 60)} min ${rec.durationSec % 60} sec`],
    ['Direction', rec.direction === 'out' ? 'Vana Saakshi called the family' : 'Incoming call to 1800 425 0101'],
    [rec.direction === 'out' ? 'Number called' : 'Caller number', `<span data-k="phone">+91 ${e(phone.slice(0, 5))} ${e(phone.slice(5))}</span>`],
    ['Caller', e(callerLabel)],
    ['Language spoken', e(LANG_NAMES[rec.language] || rec.language)],
    ['Purpose', e(KIND_NAMES[rec.kind] || rec.kind)],
    ['Claim', rec.claimId ? `<span data-k="claimId">${e(rec.claimId)}</span>${claim ? ' · ' + e(claim.name) + ', ' + e(claim.village) : ''}` : '—'],
    ['Outcome', `<span data-k="summary">${e(rec.summary)}</span>`]
  ];
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(seal.docNo)} · Call record · Vana Saakshi</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&display=swap">
<script type="application/json" id="vs-record">${json}</script>
<style>${DOC_CSS}</style></head>
<body><main class="sheet"><div class="frame">
  <div class="water">${LOGO_SVG}</div>
  <header class="head">
    <div class="brand">${LOGO_SVG}<div><b>Vana Saakshi<i>.</i></b><span>Forest Rights Act, 2006 · ${e(claim && claim.district ? claim.district : 'Nilgiris')} district</span></div></div>
    <div class="docno"><div class="k">Certified call record</div><div class="v">${e(seal.docNo)}</div><div class="s">Issued ${e(issued)}${holder ? ' to ' + e(holder.name) : ''}</div></div>
  </header>
  <h1>Record of a call to the <em>toll-free line</em></h1>
  <p class="lead">${e(r.headline)} · ${e(when)}</p>

  <h2>Call details</h2>
  <table class="details"><tbody>${detail.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</tbody></table>

  <h2>Summary</h2>
  <p class="sum">${e(r.summary)}</p>
  ${r.facts.length ? `<h2>What was recorded</h2><div class="facts">${r.facts.map(([k, v]) => `<div><span>${e(k)}</span>${e(v)}</div>`).join('')}</div>` : ''}
  ${r.corrections.length ? r.corrections.map(c => `<div class="fix"><b>Corrected during the call · ${e(c.field)}:</b> <s>${e(c.from)}</s> → ${e(c.to)} (confirmed by the caller)</div>`).join('') : ''}

  <h2>Full transcript</h2>
  <table class="tx"><tbody>${lines}</tbody></table>

  <h2>Digital seal</h2>
  <div class="seal">
    ${sealStamp(seal.sealedAt)}
    <div>
      <div class="row"><span class="k">Verification code</span><span class="code">${e(seal.code)}</span></div>
      <div class="row"><span class="k">Fingerprint of this record (SHA-256)</span><span class="hash" data-k="fingerprint">${e(seal.fingerprint)}</span></div>
      <div class="row"><span class="k">Ledger block</span>#${e(seal.block)} · sealed ${e(new Date(seal.sealedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }))}</div>
      <div class="row"><span class="k">Block hash</span><span class="hash">${e(seal.blockHash)}</span></div>
      <div class="row"><span class="k">Previous block hash</span><span class="hash">${e(seal.prevHash)}</span></div>
    </div>
  </div>
  <div class="how"><b>How to check this record.</b> Open <b>vana-saakshi.web.app/#/check</b> and upload this file, or enter the record number <b>${e(seal.docNo)}</b> and the verification code <b>${e(seal.code)}</b>.
    This record was sealed the moment the call ended. Its fingerprint is stored in the Vana Saakshi ledger, where every block is chained to the one before it. If even one letter of this record is changed, the fingerprint no longer matches and the check shows it as changed.</div>
  <footer class="foot"><span>Vana Saakshi · voice-first Forest Rights claims · toll-free 1800 425 0101</span><span>${e(seal.docNo)} · ${e(seal.code)}</span></footer>
</div></main></body></html>`;
};

VS.caseDocument = (rec, claim) => {
  const e = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const P = rec.payload, f = P.form, nb = f.neighbours || {};
  const dt = iso => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const d = iso => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const issued = new Date().toLocaleString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const docNo = `${rec.caseNo}-V${rec.version}`;
  const json = JSON.stringify({ format: 'vana-saakshi/case-record@1', docNo, code: rec.code, fingerprint: rec.fingerprint, payload: P }).replace(/</g, '\\u003c');
  const statusWord = P.status === 'titled' ? 'Title approved' : P.status === 'rejected' ? 'Not accepted' : `Step ${P.stage + 1} of 8 · ${P.stageName}`;
  const formName = P.type === 'community' ? 'Form B' : P.type === 'cfr' ? 'Form C' : 'Form A';
  const kindName = c => c.direction === 'out' ? 'Update call' : (KIND_NAMES[c.kind] || 'Call');
  const STATE = { done: 'Done', current: 'Now', upcoming: 'Coming up', rejected: 'Not accepted' };
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(docNo)} · Case record · Vana Saakshi</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&display=swap">
<script type="application/json" id="vs-record">${json}</script>
<style>${DOC_CSS}</style></head>
<body><main class="sheet"><div class="frame">
  <div class="water">${LOGO_SVG}</div>
  <header class="head">
    <div class="brand">${LOGO_SVG}<div><b>Vana Saakshi<i>.</i></b><span>Forest Rights Act, 2006 · ${e(f.district || 'Nilgiris')} district</span></div></div>
    <div class="docno"><div class="k">Certified case record</div><div class="v">${e(docNo)}</div><div class="s">Version ${e(rec.version)} · issued ${e(issued)}${rec.holder ? ' to ' + e(rec.holder.name) : ''}</div></div>
  </header>
  <h1>Forest rights claim <em data-k="claimId">${e(P.claimId)}</em></h1>
  <p class="lead">${e(formName)} · <span data-k="name">${e(f.name)}</span>, <span data-k="village">${e(f.village)}</span> · ${e(statusWord)}</p>
  <div class="band">
    <div><span>Status</span><b>${e(P.status === 'active' ? 'In progress' : P.status === 'titled' ? 'Title approved' : 'Not accepted')}</b></div>
    <div><span>Current step</span><b>${e(P.status === 'titled' ? 'Complete' : (P.stage + 1) + ' of 8 · ' + P.stageName)}</b></div>
    <div><span>Filed</span><b>${e(d(P.filedAt))} · ${P.filedVia === 'phone' ? 'by phone' : 'with FRC'}</b></div>
    <div><span>Witnesses</span><b>${P.witnesses.length} of 2</b></div>
  </div>

  <h2>Case summary</h2>
  <p class="sum">${e(rec.summary)}</p>

  <h2>Claim details · ${e(formName)}</h2>
  <div class="facts">
    <div><span>Claimant</span>${e(f.name)}</div><div><span>Husband / wife</span>${e(f.spouse || 'None')}</div>
    <div><span>Family</span><span data-k="familySize" style="display:inline;font-size:13px;color:inherit">${e(f.familySize)}</span> people</div><div><span>Village</span>${e(f.village)}, ${e(f.district)}</div>
    <div><span>Years farmed</span><span data-k="years" style="display:inline;font-size:13px;color:inherit">${e(f.years)}</span> years</div><div><span>Crops</span>${e((f.crops || []).join(', '))}</div>
    <div><span>North · East</span>${e(nb.north)} · ${e(nb.east)}</div><div><span>South · West</span>${e(nb.south)} · ${e(nb.west)}</div>
    <div><span>Claimant phone</span>+91 ${e(P.claimant.phone.slice(0, 5))} ${e(P.claimant.phone.slice(5))}</div><div><span>FRC member</span>${e(rec.frc || '—')}</div>
  </div>

  <h2>Progress of the case</h2>
  <table class="steps"><tbody>${rec.steps.map(s => `<tr><td class="n"><span class="dot ${s.state}">${s.state === 'done' ? '✓' : s.index + 1}</span></td><td class="s">${e(s.name)}<br><span class="tag ${s.state}">${STATE[s.state]}</span></td><td class="d">${s.at ? e(d(s.at)) : '—'}</td><td>${e(s.summary)}${s.points.length ? '<br><span style="color:#5E5644">' + s.points.map(e).join(' · ') + '</span>' : ''}</td></tr>`).join('')}</tbody></table>

  <h2>Witness statements</h2>
  ${P.witnesses.length ? `<table class="grid2"><thead><tr><th>Witness</th><th>Relation</th><th>Answers matching</th><th>Date</th></tr></thead><tbody>${P.witnesses.map(w => `<tr><td>${e(w.name)}${w.age ? ', ' + e(w.age) : ''}</td><td>${e(w.relation || '—')}</td><td>${e(w.score)} of ${e(w.total)}</td><td>${e(d(w.at))}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">No witness statements yet. Two village elders need to call 1800 425 0101.</p>'}

  ${P.fieldVisit.status !== 'none' || P.gramSabha || P.gramSabhaMeeting || P.decision ? `<h2>Visits and decisions</h2><table class="details"><tbody>
    ${P.fieldVisit.status === 'scheduled' ? `<tr><td>Field visit</td><td>Scheduled ${e(dt(P.fieldVisit.date))} with ${e(P.fieldVisit.officer || 'field officer')}</td></tr>` : ''}
    ${P.fieldVisit.status === 'done' ? `<tr><td>Field visit</td><td>Done ${e(d(P.fieldVisit.doneAt))} by ${e(P.fieldVisit.officer || 'field officer')} · ${e(P.fieldVisit.areaAcres)} acres measured</td></tr>` : ''}
    ${P.gramSabha ? `<tr><td>Gram Sabha</td><td>${P.gramSabha.decision === 'approved' ? 'Approved' : 'Not approved'}${P.gramSabha.votesFor != null ? ` · ${e(P.gramSabha.votesFor)} for, ${e(P.gramSabha.votesAgainst)} against` : ''} · ${e(P.gramSabha.present)}${P.gramSabha.adults ? ' of ' + e(P.gramSabha.adults) : ''} present, ${e(P.gramSabha.women)} women · ${e(d(P.gramSabha.date))}${P.gramSabha.place ? ' · ' + e(P.gramSabha.place) : ''}${P.gramSabha.resolutionNo ? ' · resolution ' + e(P.gramSabha.resolutionNo) : ''}</td></tr>`
      : P.gramSabhaMeeting && P.gramSabhaMeeting.status === 'scheduled' ? `<tr><td>Gram Sabha</td><td>Fixed for ${e(dt(P.gramSabhaMeeting.date))} · ${e(P.gramSabhaMeeting.place)}</td></tr>` : ''}
    ${P.decision ? `<tr><td>Decision</td><td>${e(P.decision.outcome || '')} by ${e(P.decision.by || '')} on ${e(d(P.decision.at))}${P.decision.reason ? ' · "' + e(P.decision.reason) + '"' : ''}</td></tr>` : ''}
  </tbody></table>` : ''}

  <h2>Calls on record</h2>
  ${P.calls.length ? `<table class="grid2"><thead><tr><th>Date</th><th>Call</th><th>Length</th><th>Call record</th></tr></thead><tbody>${P.calls.map(c => `<tr><td>${e(dt(c.at))}</td><td>${e(kindName(c))} · ${e(c.summary)}</td><td>${Math.floor(c.durationSec / 60)}:${String(c.durationSec % 60).padStart(2, '0')}</td><td class="mono">${e(c.docNo || '—')}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">No calls yet.</p>'}

  <h2>Sealed evidence in the ledger</h2>
  <table class="grid2"><thead><tr><th>Block</th><th>Record</th><th>Sealed</th><th>Fingerprint</th></tr></thead><tbody>
    ${P.seals.map(s => `<tr><td>#${e(s.block)}</td><td>${e(s.name)}</td><td>${e(dt(s.at))}</td><td class="mono">${e(s.contentHash.slice(0, 16))}…</td></tr>`).join('')}
    ${P.calls.filter(c => c.fingerprint).map(c => `<tr><td>—</td><td>Call record ${e(c.docNo)}</td><td>${e(dt(c.at))}</td><td class="mono">${e(c.fingerprint.slice(0, 16))}…</td></tr>`).join('')}
  </tbody></table>

  <h2>Digital seal</h2>
  <div class="seal">
    ${sealStamp(rec.updatedAt)}
    <div>
      <div class="row"><span class="k">Verification code</span><span class="code">${e(rec.code)}</span></div>
      <div class="row"><span class="k">Fingerprint of this case record (SHA-256)</span><span class="hash" data-k="fingerprint">${e(rec.fingerprint)}</span></div>
      <div class="row"><span class="k">Version</span>${e(rec.version)} · every step, call, witness and decision creates a new version</div>
      <div class="row"><span class="k">Ledger</span>${P.seals.length + P.calls.filter(c => c.fingerprint).length} sealed records, each chained to the block before it</div>
    </div>
  </div>
  <div class="how"><b>How to check this record.</b> Open <b>vana-saakshi.web.app/#/check</b> and upload this file, or enter the record number <b>${e(docNo)}</b> and the verification code <b>${e(rec.code)}</b>.
    The check compares every sealed record listed here with the Vana Saakshi ledger. If anything in this record is changed, it no longer matches and is shown as changed. If the case has moved on since this version, the check says so.</div>
  <footer class="foot"><span>Vana Saakshi · voice-first Forest Rights claims · toll-free 1800 425 0101</span><span>${e(docNo)} · ${e(rec.code)}</span></footer>
</div></main></body></html>`;
};

VS.downloadFile = (name, text, type = 'text/html') => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
};
VS.printDocument = (html) => {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  f.onload = () => { setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('Open the preview and use your browser to print', true); } setTimeout(() => f.remove(), 60000); }, 400); };
  f.srcdoc = html;
};
VS.openDocument = (html, name, sub = 'Sealed record · preview') => {
  const bg = document.createElement('div');
  bg.className = 'docview';
  bg.innerHTML = `<div class="docview-bar">
      <span class="docview-t">${icon('lock', '#FBF7EE', 16, 2)}<b>${esc(name)}</b><span>${esc(sub)}</span></span>
      <span class="docview-a">
        <button class="btn light sm" data-dl>${icon('download', '#1E3B2C', 15, 2)}<span>Download</span></button>
        <button class="btn ghostd sm" data-pdf>${icon('doc', '#F2EBDD', 15, 2)}<span>Save as PDF</span></button>
        <button class="docview-x" data-x aria-label="Close preview">${icon('x', '#F2EBDD', 20, 2)}</button>
      </span></div>
    <iframe title="Call record preview" class="docview-f"></iframe>`;
  document.body.appendChild(bg);
  document.body.classList.add('no-scroll');
  bg.querySelector('iframe').srcdoc = html;
  const close = () => { bg.remove(); document.body.classList.remove('no-scroll'); };
  bg.querySelector('[data-x]').onclick = close;
  bg.querySelector('[data-dl]').onclick = () => VS.downloadFile(name + '.html', html);
  bg.querySelector('[data-pdf]').onclick = () => VS.printDocument(html);
  bg.addEventListener('keydown', ev => { if (ev.key === 'Escape') close(); });
};

// ---------- the call page
VS.route('/call', async (app, params) => {
  app.innerHTML = VS.familyShell('My calls', '<p class="muted">Loading…</p>');
  const d = await api('GET', '/api/my/calls/' + encodeURIComponent(params.id || ''));
  const { call, report: r, record: seal } = d;
  const me = VS.state.user.phone;
  const docName = seal ? `${seal.docNo}_Vana-Saakshi-call-record` : 'call-record';
  const docHtml = seal ? VS.callDocument(d) : null;
  const callerLabel = r.caller && r.caller !== 'The caller' ? r.caller : 'Caller';
  const lines = (call.transcript || []).map((t, i) => Object.assign({ i }, t)).filter(t => t.who === 'ai' || t.who === 'caller');
  const kindName = call.direction === 'out' ? 'Update call' : (KIND_NAMES[call.kind] || 'Call');
  const title2 = typeof callTitle === 'function' ? callTitle(call) : call.summary;
  let at = 0;
  const txRows = (call.transcript || []).map((t, i) => {
    const off = offsetOf(call, t); if (off != null) at = off;
    if (t.who === 'event') return `<li class="tx-ev ${t.type || ''}">${esc(t.text)}</li>`;
    return `<li class="tx-l ${t.who}" data-line="${i}"><span class="tx-w">${t.who === 'ai' ? 'Saathi' : esc(callerLabel)}<span>${mmss(at)}</span></span><span class="tx-x">${esc(t.text)}</span></li>`;
  }).join('');

  app.innerHTML = VS.familyShell('My calls', `
    <a class="backlink" href="${params.from ? '#/claim?id=' + encodeURIComponent(params.from) : '#/calls'}">${icon('back', '#1E3B2C', 16, 2)}${params.from ? 'Claim ' + esc(params.from) : 'All calls'}</a>
    <header class="cd-head">
      ${ico(call.direction === 'out' ? 'out' : 'in', call.direction === 'out' ? 'terracotta' : 'forest', 22)}
      <div style="min-width:0">
        <h1 class="title">${esc(title2)}</h1>
        <div class="cd-meta">${pill(kindName, call.direction === 'out' ? 'terra' : 'forest')}<span>${icon('cal', '#6B6250', 14, 2)}${fmt.dt(call.at)}</span><span>${icon('clock', '#6B6250', 14, 2)}${fmt.dur(call.durationSec)}</span><span>${icon('globe', '#6B6250', 14, 2)}${esc(r.language)}</span>${call.claimId ? `<a href="#/claim?id=${call.claimId}">${icon('land', '#1E3B2C', 14, 2)}${esc(call.claimId)}</a>` : ''}</div>
      </div>
    </header>
    <div class="cd-grid">
      <section class="card cd-report" aria-label="Call report">
        <div class="between"><span class="label">Call report</span><span class="ai-badge">${VS.botAvatar(16)}Prepared by Saathi AI</span></div>
        <p class="cd-sum">${esc(r.summary)}</p>
        <div class="cd-stats">
          <div><b>${new Set((r.facts || []).map(f => f[0])).size || r.stats.callerTurns}</b><span>${r.facts.length ? 'Details recorded' : 'Things you said'}</span></div>
          <div><b>${r.stats.confirmed}</b><span>Answers read back</span></div>
          <div><b>${r.stats.corrections}</b><span>Corrected</span></div>
          <div><b>${fmt.dur(call.durationSec)}</b><span>Call length</span></div>
        </div>
        ${r.facts.length ? `<h3 class="cd-h">What was recorded</h3><div class="grid-kv cd-kv">${r.facts.map(([k, v]) => kv(k, esc(v))).join('')}</div>` : ''}
        ${r.corrections.length ? `<h3 class="cd-h">Corrected during the call</h3>${r.corrections.map(c => `<div class="cd-fix">${icon('check', '#1E7A46', 16, 2.2)}<span><b>${esc(c.field)}:</b> first heard <s>${esc(c.from)}</s>, corrected to <b>${esc(c.to)}</b> and confirmed by ${esc(callerLabel)}.</span></div>`).join('')}` : ''}
        ${r.moments.length ? `<h3 class="cd-h">Key moments</h3><ul class="cd-moments">${r.moments.map(m => `<li class="${m.tone}"><i></i>${esc(m.text)}</li>`).join('')}</ul>` : ''}
        ${r.next.length ? `<h3 class="cd-h">What happens next</h3><ol class="cd-next">${r.next.map(n => `<li>${esc(n)}</li>`).join('')}</ol>` : ''}
      </section>

      <aside class="card cd-doc" aria-label="Official call record">
        <div class="between"><span class="label">Official call record</span>${seal ? (seal.ok ? pill('Sealed · original', 'green', 'check') : pill('Changed after sealing', 'red', 'x')) : pill('Not sealed', 'neutral')}</div>
        ${seal ? `<button class="cd-thumb" id="preview" aria-label="Open the record preview"><iframe tabindex="-1" title="Record thumbnail" id="thumb"></iframe><span class="cd-thumb-h">${icon('eye', '#FBF7EE', 16, 2)}Preview</span></button>
        <div class="cd-ids">
          <div><span>Record no.</span><b class="mono">${esc(seal.docNo)}</b></div>
          <div><span>Verification code</span><b class="mono">${esc(seal.code)}</b></div>
          <div class="full"><span>Fingerprint (SHA-256)</span><b class="mono fp">${esc(seal.fingerprint)}</b></div>
          <div class="full"><span>Ledger</span><b>Block #${seal.block} · chained to the block before · ${seal.chainOk ? 'chain intact' : 'chain broken'}</b></div>
        </div>
        <div class="cd-acts">
          <button class="btn primary" id="dl">${icon('download', '#FBF7EE', 16, 2)}Download</button>
          <button class="btn ghost" id="pdf">${icon('doc', '#1E3B2C', 16, 2)}Save as PDF</button>
        </div>
        <a class="cd-check" href="#/check">${icon('shield', '#1E3B2C', 16, 2)}<span><b>Check if a record is original</b><span>Anyone can verify this document</span></span>${icon('arrow', '#1E3B2C', 16, 2)}</a>` : '<p class="small muted">This call was made before records were sealed.</p>'}
      </aside>

      <section class="card cd-player" aria-label="Listen to the call">
        <div class="between"><span class="label">Listen to the call</span><span class="small muted">${lines.length} turns · ${esc(r.language)}</span></div>
        <div class="pl">
          <button class="pl-play" id="play" aria-label="Play">${icon('play', '#FBF7EE', 22, 2, '#FBF7EE')}</button>
          <div class="pl-mid">
            <div class="pl-now" id="now"><b>Ready to play</b><span>Tap play to hear the whole call, or tap any line below.</span></div>
            <div class="pl-bar" id="bar"><i id="fill"></i></div>
            <div class="pl-time"><span id="t0">0:00</span><span>${fmt.dur(call.durationSec)}</span></div>
          </div>
          <div class="pl-side">
            <button class="pl-btn" id="prev" aria-label="Previous line">${icon('back', '#1E3B2C', 18, 2)}</button>
            <button class="pl-btn" id="next" aria-label="Next line">${icon('arrow', '#1E3B2C', 18, 2)}</button>
            <button class="pl-btn rate" id="rate" aria-label="Playback speed">1×</button>
          </div>
        </div>
        <ol class="tx" id="tx">${txRows}</ol>
        <p class="small muted" style="margin:10px 0 0">Played back from the sealed transcript with a computer voice.</p>
      </section>
    </div>`);

  // thumbnail + document actions
  if (seal) {
    const th = $('#thumb', app); th.srcdoc = docHtml;
    $('#preview', app).onclick = () => VS.openDocument(docHtml, docName);
    $('#dl', app).onclick = () => { VS.downloadFile(docName + '.html', docHtml); toast('Record downloaded. Open it in any browser, or check it at #/check.'); };
    $('#pdf', app).onclick = () => VS.printDocument(docHtml);
  }

  // player: reads the transcript turn by turn and highlights each line
  let pos = 0, playing = false, run = 0, rate = 1;
  const total = lines.length;
  const el = i => $(`[data-line="${lines[i].i}"]`, app);
  const show = () => {
    $$('.tx-l.on', app).forEach(x => x.classList.remove('on'));
    const l = lines[Math.min(pos, total - 1)];
    $('#fill', app).style.width = (total ? (pos / total) * 100 : 0) + '%';
    const off = offsetOf(call, l); $('#t0', app).textContent = mmss(off == null ? 0 : off);
    if (!playing && pos === 0) return;
    const node = el(Math.min(pos, total - 1)); if (node) { node.classList.add('on'); const box = $('#tx', app); box.scrollTop = node.offsetTop - box.offsetTop - 60; }
    $('#now', app).innerHTML = `<b>${l.who === 'ai' ? 'Saathi' : esc(callerLabel)} is speaking</b><span>${esc(l.text.length > 90 ? l.text.slice(0, 88) + '…' : l.text)}</span>`;
  };
  const setBtn = () => { $('#play', app).innerHTML = playing ? icon('pause', '#FBF7EE', 22, 2, '#FBF7EE') : icon('play', '#FBF7EE', 22, 2, '#FBF7EE'); $('#play', app).setAttribute('aria-label', playing ? 'Pause' : 'Play'); };
  async function loop() {
    const id = ++run;
    while (playing && pos < total && id === run) {
      show();
      const l = lines[pos];
      await VS.voice.speak(l.text.replace(/V S (\d) (\d) (\d) (\d)/, 'V S $1 $2 $3 $4'), null, { rate: 0.98 * rate, pitch: l.who === 'ai' ? 1.05 : 0.85 });
      if (id !== run || !playing) return;
      pos++;
    }
    if (pos >= total) { playing = false; pos = total; show(); $('#now', app).innerHTML = '<b>End of call</b><span>Tap play to hear it again.</span>'; setBtn(); }
  }
  const stopSpeech = () => { run++; window.speechSynthesis && speechSynthesis.cancel(); };
  $('#play', app).onclick = () => {
    if (playing) { playing = false; stopSpeech(); setBtn(); $('#now', app).innerHTML = '<b>Paused</b><span>Tap play to continue.</span>'; return; }
    if (pos >= total) pos = 0;
    playing = true; setBtn(); loop();
  };
  const jump = n => { pos = Math.max(0, Math.min(total - 1, n)); stopSpeech(); if (playing) loop(); else { playing = true; setBtn(); loop(); } };
  $('#prev', app).onclick = () => jump(pos - 1);
  $('#next', app).onclick = () => jump(pos + 1);
  $('#rate', app).onclick = () => { rate = rate === 1 ? 1.25 : rate === 1.25 ? 1.5 : 1; $('#rate', app).textContent = rate + '×'; if (playing) { stopSpeech(); loop(); } };
  $('#bar', app).onclick = ev => { const b = $('#bar', app).getBoundingClientRect(); jump(Math.floor(((ev.clientX - b.left) / b.width) * total)); };
  $$('[data-line]', app).forEach(n => n.onclick = () => jump(lines.findIndex(l => String(l.i) === n.dataset.line)));
  VS.cleanup = () => { playing = false; stopSpeech(); };
}, { roles: ['user'] });

// ---------- public check page: is this record original?
function readRecordFile(text) {
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const s = doc.getElementById('vs-record');
  if (!s) return { error: 'This file is not a Vana Saakshi call record.' };
  let data;
  try { data = JSON.parse(s.textContent); } catch (e) { return { error: 'The record inside this file is damaged.' }; }
  if (data && data.format === 'vana-saakshi/case-record@1' && data.payload) {
    const edits = [];
    const norm = x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
    const want = { claimId: data.payload.claimId, name: data.payload.form.name, village: data.payload.form.village, years: data.payload.form.years, familySize: data.payload.form.familySize, fingerprint: data.fingerprint };
    const label = { claimId: 'Claim number', name: 'Claimant name', village: 'Village', years: 'Years farmed', familySize: 'Family size', fingerprint: 'Fingerprint' };
    doc.querySelectorAll('[data-k]').forEach(n => { const k = n.dataset.k; if (k in want && norm(want[k]) !== norm(n.textContent)) edits.push({ field: label[k], sealed: want[k], now: n.textContent }); });
    return { data, edits, kind: 'case' };
  }
  if (!data || data.format !== 'vana-saakshi/call-record@1' || !data.record) return { error: 'This file is not a Vana Saakshi record.' };
  // what a person sees must match the sealed data inside the file
  const edits = [];
  const norm = x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
  doc.querySelectorAll('[data-t]').forEach(n => {
    const t = data.record.transcript[Number(n.dataset.t)];
    if (!t || norm(t.text) !== norm(n.textContent)) edits.push({ field: 'Transcript at ' + mmss(lineTime(data.record, Number(n.dataset.t))), sealed: t ? t.text : '(none)', now: n.textContent });
  });
  const want = { docNo: data.docNo, id: data.record.id, claimId: data.record.claimId, summary: data.record.summary, fingerprint: data.fingerprint };
  doc.querySelectorAll('[data-k]').forEach(n => {
    const k = n.dataset.k;
    if (k === 'phone') { if (n.textContent.replace(/\D/g, '').slice(-10) !== String(data.record.phone)) edits.push({ field: 'Caller number', sealed: data.record.phone, now: n.textContent }); return; }
    if (k in want && norm(want[k]) !== norm(n.textContent)) edits.push({ field: { docNo: 'Record number', id: 'Call reference', claimId: 'Claim', summary: 'Outcome', fingerprint: 'Fingerprint' }[k], sealed: want[k], now: n.textContent });
  });
  return { data, edits };
}

// time into the call of a transcript line (events take the time of the line before)
function lineTime(rec, i) { for (let k = i; k >= 0; k--) { const o = offsetOf(rec, rec.transcript[k]); if (o != null) return o; } return 0; }
let checkedRecord = null;
function changeLabel(c) {
  const m = String(c.field).match(/^transcript\.(\d+)\.(\w+)$/);
  if (m) return checkedRecord ? `Transcript at ${mmss(lineTime(checkedRecord, Number(m[1])))}` : `Transcript line ${Number(m[1]) + 1}`;
  return ({ phone: 'Caller number', summary: 'Outcome', durationSec: 'Duration', at: 'Date and time', claimId: 'Claim', kind: 'Purpose', language: 'Language', direction: 'Direction' })[c.field] || c.field;
}

VS.route('/check', async (app) => {
  const u = VS.state.user;
  let tab = 'file';
  const resultCard = (res, extra = {}) => {
    if (res.result === 'original' && res.kind === 'case') return `<div class="chk-res ok">
        <div class="chk-top">${sealStamp(res.issuedAt || new Date().toISOString(), '#1E7A46')}<div><span class="label" style="color:#1E7A46">Verified</span><h2>Original case record</h2><p>Every sealed record listed in this case record matches the Vana Saakshi ledger. Nothing in it has been changed.</p></div></div>
        <div class="grid-kv">${kv('Case record', esc(res.caseNo + '-V' + res.version))}${kv('Claim', esc(res.claimId))}${kv('This copy', 'Version ' + res.version)}${kv('Latest version', 'Version ' + res.currentVersion)}</div>
        ${res.currentVersion > res.version ? `<p class="chk-note">${icon('clock', '#8A5A12', 16, 2)}The case has moved on since this copy was issued. Ask for the latest version (${res.currentVersion}) to see the newest steps.</p>` : `<p class="chk-note ok">${icon('check', '#1E7A46', 16, 2.2)}This is the latest version of the case.</p>`}
        <p class="small muted mono" style="word-break:break-all;margin:12px 0 0">Fingerprint ${esc(res.fingerprint)}</p></div>`;
    if (res.result === 'original') return `<div class="chk-res ok">
        <div class="chk-top">${sealStamp(res.sealedAt, '#1E7A46')}<div><span class="label" style="color:#1E7A46">Verified</span><h2>Original record</h2><p>This record matches the fingerprint sealed in the Vana Saakshi ledger. Nothing in it has been changed.</p></div></div>
        <div class="grid-kv">${kv('Record number', esc(res.docNo))}${kv('Call date', fmt.dt(res.call.at))}${kv('Purpose', esc(KIND_NAMES[res.call.kind] || res.call.kind))}${kv('Claim', esc(res.call.claimId || '—'))}${kv('Caller number', esc(res.call.phone))}${kv('Sealed', fmt.dt(res.sealedAt) + ' · block #' + res.block)}</div>
        <p class="small muted mono" style="word-break:break-all;margin:12px 0 0">Fingerprint ${esc(res.fingerprint)}</p></div>`;
    if (res.result === 'altered') {
      const changes = (extra.edits || []).concat((res.changes || []).map(c => ({ field: changeLabel(c), sealed: typeof c.sealed === 'object' ? JSON.stringify(c.sealed) : c.sealed, now: typeof c.now === 'object' ? JSON.stringify(c.now) : c.now })));
      return `<div class="chk-res bad">
        <div class="chk-top"><span class="chk-x">${icon('x', '#FFFFFF', 40, 3)}</span><div><span class="label" style="color:var(--red)">Not genuine</span><h2>This record has been changed</h2><p>${esc(res.reason || 'It does not match the fingerprint sealed in the Vana Saakshi ledger. Do not trust this copy.')}</p></div></div>
        ${changes.length ? `<h3 class="cd-h">What is different</h3><ul class="chk-diff">${changes.slice(0, 8).map(c => `<li><b>${esc(c.field)}</b><span class="was">Sealed: ${esc(String(c.sealed).slice(0, 160))}</span><span class="now">This copy: ${esc(String(c.now).slice(0, 160))}</span></li>`).join('')}</ul>` : ''}
        ${res.caseNo ? `<p class="small muted" style="margin:12px 0 0">Claim ${esc(res.claimId)} · the latest genuine version is ${esc(res.caseNo)}-V${esc(res.currentVersion || '')}.</p>` : ''}
        ${res.docNo ? `<p class="small muted" style="margin:12px 0 0">The genuine record is ${esc(res.docNo)}, sealed ${fmt.dt(res.sealedAt)} in block #${res.block}.</p>` : ''}</div>`;
    }
    return `<div class="chk-res unk"><div class="chk-top"><span class="chk-x q">?</span><div><span class="label">Not found</span><h2>No such record</h2><p>${esc(res.reason || 'There is no sealed call with this record number.')}</p></div></div></div>`;
  };
  const draw = (resultHtml = '') => {
    const body = `
      <div class="chk">
        ${u ? `<a class="backlink" href="javascript:history.back()">${icon('back', '#1E3B2C', 16, 2)}Back</a>` : ''}
        <div class="chk-hero">${sealStamp(new Date().toISOString())}<div>${title('Check a <em>record</em>', 'Find out if a Vana Saakshi call record or case record is original, or has been changed. No sign-in needed.')}</div></div>
        <div class="card stack" style="gap:16px">
          <div class="tabs2" role="tablist"><a role="tab" href="#" data-tab="file" class="${tab === 'file' ? 'on' : ''}" aria-selected="${tab === 'file'}">Upload the record file</a><a role="tab" href="#" data-tab="code" class="${tab === 'code' ? 'on' : ''}" aria-selected="${tab === 'code'}">Enter record number</a></div>
          ${tab === 'file' ? `<label class="drop" id="drop" for="file">${icon('upload', '#1E3B2C', 28, 2)}<b>Drop the record file here</b><span>or tap to choose the .html file you downloaded</span><input type="file" id="file" accept=".html,.htm,text/html" hidden></label>`
          : `<form id="codef" class="stack" style="gap:12px">
              <div class="field"><label for="no">Record number</label><div class="input"><input id="no" placeholder="VS-CR-000001 or VS-CASE-1001-V1" autocomplete="off"></div></div>
              <div class="field"><label for="code">Verification code</label><div class="input"><input id="code" placeholder="E652-093C-036D" autocomplete="off"></div><span class="hint">Both are printed in the Digital seal box on the record.</span></div>
              <button class="btn primary lg block">Check record</button></form>`}
        </div>
        <div id="res">${resultHtml}</div>
        <p class="small muted" style="text-align:center;margin:0">${VS.local ? 'Live demo: the ledger is kept in this browser, so check records in the same browser that downloaded them.' : 'Checks are made against the Vana Saakshi ledger.'}</p>
      </div>`;
    app.innerHTML = u && u.role === 'user' ? VS.familyShell('Check a record', body) : `<div class="screen bg-light"><header class="topbar"><div class="in">${brand(u ? VS.homeFor(u.role) : '#/')}<a class="small" href="${u ? VS.homeFor(u.role) : '#/login'}" style="font-weight:600">${u ? 'Back to the app' : 'Sign in'}</a></div></header><div class="page">${body}</div></div>`;
    $$('[data-tab]', app).forEach(a => a.onclick = ev => { ev.preventDefault(); tab = a.dataset.tab; draw(); });
    const file = $('#file', app);
    if (file) {
      const handle = async f => {
        if (!f) return;
        const read = readRecordFile(await f.text());
        if (read.error) { $('#res', app).innerHTML = resultCard({ result: 'unknown', reason: read.error }); return; }
        if (read.kind === 'case') {
          const res = await api('POST', '/api/check', { caseRecord: read.data.payload, fingerprint: read.data.fingerprint });
          if (res.result === 'original' && read.edits.length) { res.result = 'altered'; res.reason = 'The text you can read in this file was changed after it was issued, so it no longer matches its seal.'; }
          $('#res', app).innerHTML = resultCard(res, { edits: read.edits });
          $('#res', app).scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        checkedRecord = read.data.record;
        const res = await api('POST', '/api/check', { record: read.data.record });
        if (res.result === 'original' && read.edits.length) { res.result = 'altered'; res.reason = 'The text you can read in this file was changed after it was issued, so it no longer matches its seal.'; }
        if (res.result === 'original' && read.data.fingerprint !== res.fingerprint) { res.result = 'altered'; res.reason = 'The fingerprint printed on this file is not the one in the ledger.'; }
        $('#res', app).innerHTML = resultCard(res, { edits: read.edits });
        $('#res', app).scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      file.onchange = () => handle(file.files[0]);
      const drop = $('#drop', app);
      drop.ondragover = ev => { ev.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = ev => { ev.preventDefault(); drop.classList.remove('over'); handle(ev.dataTransfer.files[0]); };
    }
    const cf = $('#codef', app);
    if (cf) cf.onsubmit = async ev => {
      ev.preventDefault();
      try { const res = await api('POST', '/api/check', { docNo: $('#no', app).value, code: $('#code', app).value }); $('#res', app).innerHTML = resultCard(res); }
      catch (e) { toast(e.message, true); }
    };
  };
  draw();
});

// ---------- Gram Sabha notice (to read out and put on the notice board) and resolution
VS.gsDocument = (m, kind) => {
  const e = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TZ = { timeZone: 'Asia/Kolkata' };
  const day = iso => new Date(iso).toLocaleDateString('en-IN', Object.assign({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, TZ));
  const tm = iso => new Date(iso).toLocaleTimeString('en-IN', Object.assign({ hour: 'numeric', minute: '2-digit', hour12: true }, TZ));
  const d = iso => new Date(iso).toLocaleDateString('en-IN', Object.assign({ day: 'numeric', month: 'short', year: 'numeric' }, TZ));
  const res = kind === 'resolution';
  const docNo = res ? m.resolutionNo : m.id;
  const issued = new Date().toLocaleString('en-IN', Object.assign({ day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }, TZ));
  const r = cid => (m.results || []).find(x => x.claimId === cid);
  const frcName = String(m.fixedBy || '').replace(/ \(FRC\)$/, '');
  const body = res ? `
  <h1>Gram Sabha <em>resolution</em></h1>
  <p class="lead">${e(m.village)} Gram Sabha · claims under the Forest Rights Act, 2006</p>
  <div class="band"><div><span>Held on</span><b>${e(d(m.date))}</b></div><div><span>Present</span><b>${e(m.attendance.present)} of ${e(m.adults)} adults</b></div><div><span>Women</span><b>${e(m.attendance.women)}</b></div><div><span>Quorum</span><b>Met</b></div></div>
  <h2>Resolution</h2>
  <p class="sum">The Gram Sabha of ${e(m.village)}, convened by the ${e(m.convenedBy)} and meeting at ${e(m.place)} on ${e(day(m.date))} at ${e(tm(m.date))}, with ${e(m.attendance.present)} of its ${e(m.adults)} adult members present (${e(m.attendance.women)} of them women), considered the claims below. Each claim was prepared and verified by the Forest Rights Committee, with the statements of two village elders and a field visit. The claims were read out, the claimants were heard, and the Gram Sabha resolved by simple majority as follows. Approved claims are forwarded to the Sub-Divisional Level Committee.</p>
  <h2>Decisions</h2>
  <table class="grid2"><thead><tr><th>Claim</th><th>Claimant</th><th>Land</th><th>Present</th><th>Vote</th><th>Decision</th></tr></thead><tbody>
  ${m.claims.filter(c => r(c.id)).map(c => { const x = r(c.id); return `<tr><td class="mono">${e(c.id)}</td><td>${e(c.name)}</td><td>${c.areaAcres ? e(c.areaAcres) + ' acres' : '—'}</td><td>${x.claimantPresent ? 'Yes' : 'No'}</td><td>${e(x.votesFor)} for · ${e(x.votesAgainst)} against</td><td><b>${x.decision === 'approved' ? 'Approved' : 'Not approved'}</b>${x.reason ? '<br><span class="mono">' + e(x.reason) + '</span>' : ''}</td></tr>`; }).join('')}
  </tbody></table>
  <h2>Quorum</h2>
  <table class="details"><tbody>
    <tr><td>Adults present</td><td>${e(m.attendance.present)} of ${e(m.adults)} (at least ${e(Math.ceil(m.adults / 2))} needed)</td></tr>
    <tr><td>Women present</td><td>${e(m.attendance.women)} (at least one-third of those present)</td></tr>
    <tr><td>Claimants present</td><td>${e(m.attendance.claimantsPresent)} of ${e(m.results.length)} (at least half needed)</td></tr>
    <tr><td>Recorded</td><td>${e(new Date(m.heldAt).toLocaleString('en-IN', Object.assign({ day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }, TZ)))} by ${e(m.fixedBy)} · each decision sealed in the Vana Saakshi ledger</td></tr>
  </tbody></table>`
  : `
  <h1>Notice of <em>Gram Sabha</em></h1>
  <p class="lead">${e(m.village)} Gram Sabha · claims under the Forest Rights Act, 2006</p>
  <div class="band"><div><span>Date</span><b>${e(d(m.date))}</b></div><div><span>Time</span><b>${e(tm(m.date))}</b></div><div><span>Place</span><b>${e(m.place)}</b></div><div><span>Quorum</span><b>${e(Math.ceil(m.adults / 2))} of ${e(m.adults)}</b></div></div>
  <h2>Notice</h2>
  <p class="sum">All adult members of the ${e(m.village)} Gram Sabha are asked to attend a meeting on <b>${e(day(m.date))}</b> at <b>${e(tm(m.date))}</b>, at <b>${e(m.place)}</b>. The meeting is convened by the ${e(m.convenedBy)}. The Forest Rights Committee will place the forest rights claims below before the village. Each claim will be read out, the family will be heard, and the Gram Sabha will vote.</p>
  <h2>Agenda</h2>
  <table class="grid2"><thead><tr><th>#</th><th>Claim</th><th>Claimant</th><th>Land</th><th>Witnesses</th></tr></thead><tbody>
  ${m.claims.map((c, i) => `<tr><td>${i + 1}</td><td class="mono">${e(c.id)}</td><td>${e(c.name)}</td><td>${c.areaAcres ? e(c.areaAcres) + ' acres · ' : ''}${e((c.crops || []).join(', '))}</td><td>${e(c.witnesses.map(w => w.name).join(', '))}</td></tr>`).join('')}
  </tbody></table>
  <h2>Please note</h2>
  <table class="details"><tbody>
    <tr><td>Who should come</td><td>Every adult member. At least ${e(Math.ceil(m.adults / 2))} of the ${e(m.adults)} adults must be present, and at least one-third of those present must be women.</td></tr>
    <tr><td>Claimants</td><td>Each claimant, or someone from the family, should come. At least half of the claimants must be present.</td></tr>
    <tr><td>Decision</td><td>By simple majority of those present. No papers are needed.</td></tr>
    <tr><td>Fixed</td><td>${e(d(m.createdAt))} by ${e(m.fixedBy)} with the Gram Panchayat secretary, ${e(m.secretary)}${m.moves && m.moves.length ? ` · moved from ${e(d(m.moves[m.moves.length - 1].from))}` : ''}</td></tr>
  </tbody></table>`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(docNo)} · Gram Sabha ${res ? 'resolution' : 'notice'} · Vana Saakshi</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&display=swap">
<style>${DOC_CSS}
  .signs { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-top: 36px; }
  .signs div { border-top: 1px solid var(--ink); padding-top: 8px; font-size: 12px; }
  .signs b { display: block; font-size: 13px; } .signs span { color: var(--label); }
  @media (max-width: 640px) { .signs { grid-template-columns: 1fr; } }
</style></head>
<body><main class="sheet"><div class="frame">
  <div class="water">${LOGO_SVG}</div>
  <header class="head">
    <div class="brand">${LOGO_SVG}<div><b>Vana Saakshi<i>.</i></b><span>Forest Rights Act, 2006 · Nilgiris district</span></div></div>
    <div class="docno"><div class="k">${res ? 'Gram Sabha resolution' : 'Gram Sabha notice'}</div><div class="v">${e(docNo)}</div><div class="s">Issued ${e(issued)}</div></div>
  </header>
  ${body}
  <div class="signs">
    <div><b>${e(frcName || 'FRC member')}</b><span>Forest Rights Committee, ${e(m.village)}</span></div>
    <div><b>${e(m.secretary)}</b><span>Gram Panchayat secretary · secretary of the Gram Sabha</span></div>
  </div>
  <footer class="foot"><span>Vana Saakshi · voice-first Forest Rights claims · toll-free 1800 425 0101</span><span>${e(docNo)}</span></footer>
</div></main></body></html>`;
};
