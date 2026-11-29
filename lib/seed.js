// Demo data for the Nilgiris district: officers, families, claims at every stage,
// witness statements and the sealed ledger. Run `npm run reset` to start fresh.
const ledger = require('./ledger');
const { areaAcres, samplePlot } = require('./geo');

const DAY = 86400000;
const ago = (days, hour = 11) => {
  const d = new Date(Date.now() - days * DAY);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
const ahead = (days, hour = 10) => {
  const d = new Date(Date.now() + days * DAY);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

const VILLAGES = {
  Sholur: [11.3862, 76.6489],
  Kotagiri: [11.4216, 76.8613],
  Masinagudi: [11.5704, 76.6416]
};

function witness(id, name, phone, age, village, relation, answers, score, flags, inPerson, at) {
  return { id, name, phone, age, village, relation, answers, score, total: 5, flags, inPerson, at };
}

function claim(o) {
  const [lat, lng] = VILLAGES[o.village];
  const boundary = o.acres ? samplePlot(lat + (o.dLat || 0), lng + (o.dLng || 0), o.acres, 18, o.n) : [];
  return {
    id: o.id,
    claimantPhone: o.phone,
    form: {
      name: o.name, spouse: o.spouse, familySize: o.family, village: o.village, district: 'Nilgiris',
      years: o.years, crops: o.crops, neighbours: o.neighbours
    },
    type: o.type || 'individual',
    filedVia: o.via || 'phone',
    createdAt: o.filed,
    stage: o.stage,
    status: o.status || 'active',
    stageSince: o.since,
    history: o.history,
    witnesses: o.witnesses || [],
    fieldVisit: o.visit ? {
      date: o.visit.date, officer: 'K. Suresh', status: o.visit.status,
      boundary: o.visit.status === 'done' ? boundary : [],
      areaAcres: o.visit.status === 'done' ? areaAcres(boundary) : null,
      photos: o.visit.status === 'done' ? ['photo-1.jpg', 'photo-2.jpg', 'photo-3.jpg', 'photo-4.jpg'].slice(0, o.visit.photos || 3) : [],
      report: o.visit.status === 'done' ? (o.visit.report || 'Boundary walked with family and FRC. Matches neighbours\' accounts.') : '',
      doneAt: o.visit.status === 'done' ? o.visit.doneAt : null
    } : { date: null, officer: null, status: 'none', boundary: [], areaAcres: null, photos: [], report: '', doneAt: null },
    gramSabha: o.gs || null,
    decision: o.decision || null
  };
}

function h(stage, at, by, note) { return { stage, at, by, note }; }

function build() {
  const db = {
    meta: { nextClaim: 2041, createdAt: new Date().toISOString(), district: 'Nilgiris' },
    users: [],
    claims: [],
    calls: [],
    callbacks: [],
    ledger: [],
    sessions: {},
    audit: [],
    // Department directory used by the admin's automatic ID check
    directory: ['TN-FD-2291', 'TN-FD-3310', 'TN-FD-1204', 'TN-RV-0457', 'TN-RV-0611', 'TN-DLC-0102', 'FRC-SHL-02', 'FRC-SHL-07', 'FRC-KTG-03', 'FRC-MSG-01']
  };

  const officer = (name, phone, role, officerId, area, status, createdAt) =>
    ({ id: 'U-' + phone, name, phone, role, officerId, area, status, createdAt: createdAt || ago(60) });
  db.users.push(
    officer('A. Prakash', '9000000001', 'admin', 'TN-DLC-0102', 'Nilgiris district', 'active'),
    officer('Ramesh', '9000000002', 'frc', 'FRC-SHL-02', 'Sholur', 'active'),
    officer('K. Suresh', '9000000003', 'field', 'TN-FD-2291', 'Gudalur forest range', 'active'),
    officer('R. Devi', '9000000004', 'committee', 'TN-RV-0457', 'District committee, Nilgiris', 'active'),
    officer('Bellie', '9000000005', 'frc', 'FRC-KTG-03', 'Kotagiri', 'active'),
    officer('M. Lakshmanan', '9000000006', 'frc', 'FRC-MSG-01', 'Masinagudi', 'active')
  );

  const fam = (name, phone, village) => ({ id: 'U-' + phone, name, phone, role: 'user', area: village, status: 'active', createdAt: ago(90) });

  const W = {
    joghi: witness('W-1', 'Joghi', '9443300101', 68, 'Kotagiri', 'Neighbour', [], 5, [], 'confirmed', ago(80)),
    paapi: witness('W-2', 'Paapi', '9443300102', 63, 'Kotagiri', 'Grazes cattle nearby', [], 4, [], 'confirmed', ago(80, 15))
  };
  const ans = (crops, years, north, south, west) => [
    { q: 'What does this family grow on that land?', key: 'crops', said: crops, match: true },
    { q: 'Since when have they farmed it?', key: 'years', said: years, match: true },
    { q: 'Who farms the land to the north?', key: 'north', said: north, match: true },
    { q: 'Who farms the land to the south?', key: 'south', said: south, match: true },
    { q: 'What is on the west side?', key: 'west', said: west, match: true }
  ];
  W.joghi.answers = ans('Ragi, beans and some tea', 'Over thirty years', 'Joghi himself', 'Maari', 'A footpath to the temple');
  W.paapi.answers = ans('Tea and ragi', 'Thirty years', 'Joghi', 'Maari', 'I am not sure');
  W.paapi.answers[4].match = false;

  const claims = [
    claim({ id: 'VS-2019', phone: '9488800019', name: 'Chinnamma', spouse: 'Late Kunnan', family: 3, village: 'Kotagiri', years: 35,
      crops: ['Ragi', 'Beans', 'Tea'], neighbours: { north: 'Joghi', east: 'Forest', south: 'Maari', west: 'Footpath' },
      filed: ago(88), stage: 6, since: ago(14), n: 3, acres: 3.1,
      history: [h(0, ago(88), 'Phone line', 'Filed by phone'), h(1, ago(88), 'Phone line', 'Sent to Kotagiri FRC'), h(2, ago(88), 'Phone line', 'Waiting for witnesses'), h(3, ago(80), 'Phone line', '2 witnesses recorded'), h(4, ago(52), 'K. Suresh', 'Field report submitted'), h(5, ago(48), 'Kotagiri FRC', 'Gram Sabha approved · 52 present'), h(6, ago(14), 'Sub-division, Gudalur', 'Passed')],
      witnesses: [W.joghi, W.paapi], visit: { date: ago(52, 10), status: 'done', doneAt: ago(52, 13), photos: 4 },
      gs: { date: ago(48, 10), decision: 'approved', present: 52, women: 21 } }),
    claim({ id: 'VS-2027', phone: '9488800027', name: 'Nanji', spouse: 'Bellie', family: 4, village: 'Kotagiri', years: 22,
      crops: ['Tea', 'Beans'], neighbours: { north: 'Forest', east: 'Rangan', south: 'Road', west: 'Kaalan' },
      filed: ago(95), stage: 6, since: ago(33), n: 5, acres: 1.9, dLat: 0.006,
      history: [h(0, ago(95), 'Phone line', 'Filed by phone'), h(1, ago(95), 'Phone line', 'Sent to Kotagiri FRC'), h(2, ago(95), 'Phone line', 'Waiting for witnesses'), h(3, ago(85), 'Phone line', '2 witnesses recorded'), h(4, ago(60), 'K. Suresh', 'Field report submitted'), h(5, ago(55), 'Kotagiri FRC', 'Gram Sabha approved · 47 present'), h(6, ago(33), 'Sub-division, Gudalur', 'Passed')],
      witnesses: [
        witness('W-3', 'Rangan', '9443300210', 55, 'Kotagiri', 'Neighbour', ans('Tea', 'Twenty years', 'Forest', 'The road', 'Kaalan'), 5, [], 'confirmed', ago(85)),
        witness('W-4', 'Kaalan', '9443300210', 49, 'Kotagiri', 'Neighbour', ans('Coffee', 'Ten years', 'Forest', 'Road', 'Me'), 3, ['Same phone number as another witness on this claim'], null, ago(85, 14))
      ],
      visit: { date: ago(60, 10), status: 'done', doneAt: ago(60, 12) }, gs: { date: ago(55), decision: 'approved', present: 47, women: 18 } }),
    claim({ id: 'VS-2036', phone: '9488800036', name: 'Bomman', spouse: 'Mathi', family: 6, village: 'Masinagudi', years: 41,
      crops: ['Ragi', 'Little millet'], neighbours: { north: 'Kethan', east: 'Stream', south: 'Forest', west: 'Siddhan' },
      filed: ago(70), stage: 6, since: ago(21), n: 7, acres: 2.6,
      history: [h(0, ago(70), 'Phone line', 'Filed by phone'), h(1, ago(70), 'Phone line', 'Sent to Masinagudi FRC'), h(2, ago(70), 'Phone line', 'Waiting for witnesses'), h(3, ago(66), 'Phone line', '2 witnesses recorded'), h(4, ago(45), 'K. Suresh', 'Field report submitted'), h(5, ago(40), 'Masinagudi FRC', 'Gram Sabha approved · 61 present'), h(6, ago(21), 'Sub-division, Gudalur', 'Passed')],
      witnesses: [
        witness('W-5', 'Kethan', '9443300301', 72, 'Masinagudi', 'Neighbour', ans('Ragi', 'Forty years', 'Kethan', 'Forest', 'Siddhan'), 4, [], 'confirmed', ago(66)),
        witness('W-6', 'Siddhan', '9443300302', 60, 'Masinagudi', 'Neighbour', ans('Ragi and millet', 'Since his father', 'Kethan', 'Forest', 'Siddhan'), 4, [], 'confirmed', ago(66, 15))
      ],
      visit: { date: ago(45, 10), status: 'done', doneAt: ago(45, 12) }, gs: { date: ago(40), decision: 'approved', present: 61, women: 25 } }),
    claim({ id: 'VS-2040', phone: '9486033120', name: 'Maadhan', spouse: 'Kethi', family: 5, village: 'Sholur', years: 50,
      crops: ['Ragi', 'Pepper'], neighbours: { north: 'Forest', east: 'Jogi', south: 'Lakshmi', west: 'Stream' },
      filed: ago(40), stage: 5, since: ago(9), n: 9, acres: 2.9, dLat: 0.004,
      history: [h(0, ago(40), 'Phone line', 'Filed by phone'), h(1, ago(40), 'Phone line', 'Sent to Sholur FRC'), h(2, ago(40), 'Phone line', 'Waiting for witnesses'), h(3, ago(37), 'Phone line', '2 witnesses recorded'), h(4, ago(20), 'K. Suresh', 'Field report submitted'), h(5, ago(9), 'Sholur FRC', 'Gram Sabha approved · 58 present')],
      witnesses: [
        witness('W-7', 'Jogi', '9443300401', 58, 'Sholur', 'Neighbour', ans('Ragi and pepper', 'Fifty years', 'Forest', 'Lakshmi', 'The stream'), 5, [], 'confirmed', ago(37)),
        witness('W-8', 'Rangi', '9443300402', 66, 'Sholur', 'Same village', ans('Ragi', 'Very long, forty or fifty', 'Forest', 'Lakshmi', 'Stream'), 4, [], 'confirmed', ago(37, 15))
      ],
      visit: { date: ago(20, 10), status: 'done', doneAt: ago(20, 12) }, gs: { date: ago(9), decision: 'approved', present: 58, women: 22 } }),
    claim({ id: 'VS-2035', phone: '9488800035', name: 'Rangi', spouse: 'Late Bellan', family: 2, village: 'Sholur', years: 33,
      crops: ['Ragi', 'Beans'], neighbours: { north: 'Jogi', east: 'Forest', south: 'Road', west: 'Mari' },
      filed: ago(30), stage: 4, since: ago(6), n: 11, acres: 1.4, dLng: 0.006,
      history: [h(0, ago(30), 'Phone line', 'Filed by phone'), h(1, ago(30), 'Phone line', 'Sent to Sholur FRC'), h(2, ago(30), 'Phone line', 'Waiting for witnesses'), h(3, ago(27), 'Phone line', '3 witnesses recorded'), h(4, ago(6), 'K. Suresh', 'Field report submitted')],
      witnesses: [
        witness('W-9', 'Jogi', '9443300401', 58, 'Sholur', 'Neighbour', ans('Ragi, beans', 'Thirty years', 'Me', 'Road', 'Mari'), 5, [], 'confirmed', ago(27)),
        witness('W-10', 'Mari', '9443300403', 51, 'Sholur', 'Neighbour', ans('Ragi', 'Thirty', 'Jogi', 'The road', 'My field'), 4, [], 'confirmed', ago(27, 14))
      ],
      visit: { date: ago(6, 10), status: 'done', doneAt: ago(6, 12) } }),
    claim({ id: 'VS-2038', phone: '9488800038', name: 'Jogi', spouse: 'Paapi', family: 6, village: 'Sholur', years: 38,
      crops: ['Ragi', 'Coffee'], neighbours: { north: 'Forest', east: 'Rangi', south: 'Maadhan', west: 'Stream' },
      filed: ago(26), stage: 4, since: ago(4), n: 13, acres: 2.2, dLng: -0.006,
      history: [h(0, ago(26), 'Phone line', 'Filed by phone'), h(1, ago(26), 'Phone line', 'Sent to Sholur FRC'), h(2, ago(26), 'Phone line', 'Waiting for witnesses'), h(3, ago(24), 'Phone line', '2 witnesses recorded'), h(4, ago(4), 'K. Suresh', 'Field report submitted')],
      witnesses: [
        witness('W-11', 'Maadhan', '9486033120', 71, 'Sholur', 'Neighbour', ans('Ragi and coffee', 'Nearly forty years', 'Forest', 'Me', 'The stream'), 5, [], 'confirmed', ago(24)),
        witness('W-12', 'Rangi', '9443300402', 66, 'Sholur', 'Same village', ans('Coffee, ragi', 'Thirty-five', 'Forest', 'Maadhan', 'Stream'), 5, [], 'confirmed', ago(24, 15))
      ],
      visit: { date: ago(4, 10), status: 'done', doneAt: ago(4, 12) } }),
    claim({ id: 'VS-2043', phone: '9488800043', name: 'Mari', spouse: 'Kaalan', family: 4, village: 'Sholur', years: 27,
      crops: ['Ragi', 'Tapioca'], neighbours: { north: 'Rangi', east: 'Forest', south: 'Road', west: 'Bellan' },
      filed: ago(12), stage: 3, since: ago(9), via: 'frc',
      history: [h(0, ago(12), 'Ramesh (FRC)', 'Filed by FRC member for the family'), h(1, ago(12), 'Ramesh (FRC)', 'Received by Sholur FRC'), h(2, ago(12), 'Phone line', 'Waiting for witnesses'), h(3, ago(9), 'Phone line', '2 witnesses recorded')],
      witnesses: [
        witness('W-13', 'Rangi', '9443300402', 66, 'Sholur', 'Same village', ans('Ragi, tapioca', 'Twenty-five years', 'Me', 'Road', 'Bellan'), 5, [], null, ago(9)),
        witness('W-14', 'Bellan', '9443300404', 45, 'Sholur', 'Neighbour', ans('Ragi', 'Since marriage', 'Rangi', 'Road', 'Me'), 4, [], null, ago(9, 15))
      ],
      visit: { date: ahead(7, 10), status: 'scheduled' } }),
    claim({ id: 'VS-2039', phone: '9486033120', name: 'Maadhan', spouse: 'Kethi', family: 5, village: 'Sholur', years: 50, type: 'community',
      crops: ['Grazing', 'Honey', 'Firewood'], neighbours: { north: 'Sholur forest', east: 'Jogi', south: 'Temple path', west: 'Stream' },
      filed: ago(16), stage: 3, since: ago(11),
      history: [h(0, ago(16), 'Phone line', 'Filed by phone'), h(1, ago(16), 'Phone line', 'Sent to Sholur FRC'), h(2, ago(16), 'Phone line', 'Waiting for witnesses'), h(3, ago(11), 'Phone line', '2 witnesses recorded'), h(3, ago(2, 17), 'K. Suresh', 'Field visit fixed')],
      witnesses: [
        witness('W-17', 'Jogi', '9443300401', 58, 'Sholur', 'Neighbour', ans('Cattle grazing and honey', 'Fifty years and more', 'The forest', 'Temple path', 'Stream'), 5, [], null, ago(13)),
        witness('W-18', 'Rangi', '9443300402', 66, 'Sholur', 'Same village', ans('Grazing, honey', 'Since his father', 'Forest', 'Temple', 'Stream'), 4, [], null, ago(11, 15))
      ],
      visit: { date: ahead(3, 10), status: 'scheduled' } }),
    claim({ id: 'VS-2042', phone: '9486033120', name: 'Maadhan', spouse: 'Kethi', family: 5, village: 'Sholur', years: 22,
      crops: ['Pepper', 'Banana'], neighbours: { north: 'Stream', east: 'Forest', south: 'Bellan', west: 'Footpath' },
      filed: ago(2, 10), stage: 2, since: ago(2, 10), dLng: 0.009,
      history: [h(0, ago(2, 10), 'Phone line', 'Filed by phone'), h(1, ago(2, 10), 'Phone line', 'Sent to Sholur FRC'), h(2, ago(2, 10), 'Phone line', 'Waiting for witnesses')],
      witnesses: [witness('W-19', 'Bellan', '9443300404', 45, 'Sholur', 'Neighbour on the south', ans('Pepper and banana', 'About twenty years', 'The stream', 'Me', 'Footpath'), 5, [], null, ago(1, 16))] }),
    claim({ id: 'VS-2028', phone: '9486033120', name: 'Maadhan (for Sholur Gram Sabha)', spouse: '—', family: 212, village: 'Sholur', years: 80, type: 'cfr',
      crops: ['Honey', 'Gooseberry', 'Firewood', 'Grazing'], neighbours: { north: 'Avalanche reserve', east: 'Kotagiri boundary', south: 'Sholur road', west: 'Moyar stream' },
      filed: ago(75), stage: 6, since: ago(15), n: 21, acres: 9.8, dLat: -0.008,
      history: [h(0, ago(75), 'Phone line', 'Filed by phone'), h(1, ago(75), 'Phone line', 'Sent to Sholur FRC'), h(2, ago(75), 'Phone line', 'Waiting for witnesses'), h(3, ago(70), 'Phone line', '2 witnesses recorded'), h(4, ago(45), 'K. Suresh', 'Field report submitted'), h(5, ago(38), 'Sholur FRC', 'Gram Sabha approved · 131 present'), h(6, ago(15), 'Sub-division, Gudalur', 'Passed')],
      witnesses: [
        witness('W-20', 'Rangi', '9443300402', 66, 'Sholur', 'Same village', ans('Honey and gooseberry', 'Since our grandfathers', 'The reserve', 'The road', 'Moyar stream'), 4, [], 'confirmed', ago(72)),
        witness('W-21', 'Jogi', '9443300401', 58, 'Sholur', 'Same village', ans('Honey, firewood, grazing', 'Eighty years', 'Reserve forest', 'Sholur road', 'Moyar'), 5, [], 'confirmed', ago(70))
      ],
      visit: { date: ago(45, 10), status: 'done', doneAt: ago(45, 14), photos: 4 }, gs: { date: ago(38), decision: 'approved', present: 131, women: 52 } }),
    claim({ id: 'VS-2012', phone: '9486033120', name: 'Maadhan', spouse: 'Kethi', family: 5, village: 'Sholur', years: 45,
      crops: ['Ragi', 'Vegetables'], neighbours: { north: 'Jogi', east: 'Temple path', south: 'Forest', west: 'Rangi' },
      filed: ago(160), stage: 7, since: ago(30), status: 'titled', n: 23, acres: 0.8, dLat: 0.002, dLng: 0.002,
      history: [h(0, ago(160), 'Phone line', 'Filed by phone'), h(1, ago(160), 'Phone line', 'Sent to Sholur FRC'), h(2, ago(160), 'Phone line', 'Waiting for witnesses'), h(3, ago(152), 'Phone line', '2 witnesses recorded'), h(4, ago(120), 'K. Suresh', 'Field report submitted'), h(5, ago(110), 'Sholur FRC', 'Gram Sabha approved · 55 present'), h(6, ago(70), 'Sub-division, Gudalur', 'Passed'), h(7, ago(30), 'District committee', 'Approved · title to be issued')],
      witnesses: [
        witness('W-22', 'Jogi', '9443300401', 58, 'Sholur', 'Neighbour', ans('Ragi and vegetables', 'Forty five years', 'Me', 'Forest', 'Rangi'), 5, [], 'confirmed', ago(155)),
        witness('W-23', 'Rangi', '9443300402', 66, 'Sholur', 'Neighbour', ans('Ragi', 'Very long', 'Jogi', 'Forest', 'My land'), 4, [], 'confirmed', ago(152))
      ],
      visit: { date: ago(120, 10), status: 'done', doneAt: ago(120, 12) }, gs: { date: ago(110), decision: 'approved', present: 55, women: 20 },
      decision: { outcome: 'approved', by: 'District committee', reason: '', at: ago(30) } }),
    claim({ id: 'VS-2044', phone: '9488800044', name: 'Bellan', spouse: 'Sevi', family: 3, village: 'Sholur', years: 19,
      crops: ['Ragi'], neighbours: { north: 'Mari', east: 'Forest', south: 'Road', west: 'Stream' },
      filed: ago(3), stage: 2, since: ago(3),
      history: [h(0, ago(3), 'Phone line', 'Filed by phone'), h(1, ago(3), 'Phone line', 'Sent to Sholur FRC'), h(2, ago(3), 'Phone line', 'Waiting for witnesses')] }),
    claim({ id: 'VS-1987', phone: '9488801987', name: 'Kaali', spouse: 'Maran', family: 4, village: 'Masinagudi', years: 30,
      crops: ['Ragi', 'Beans'], neighbours: { north: 'Forest', east: 'Bomman', south: 'Stream', west: 'Road' },
      filed: ago(120), stage: 5, since: ago(6), status: 'rejected', n: 17, acres: 1.7, dLat: -0.005,
      history: [h(0, ago(120), 'Phone line', 'Filed by phone'), h(1, ago(120), 'Phone line', 'Sent to Masinagudi FRC'), h(2, ago(120), 'Phone line', 'Waiting for witnesses'), h(3, ago(112), 'Phone line', '2 witnesses recorded'), h(4, ago(80), 'K. Suresh', 'Field report submitted'), h(5, ago(70), 'Masinagudi FRC', 'Gram Sabha approved · 49 present')],
      witnesses: [
        witness('W-15', 'Bomman', '9488800036', 70, 'Masinagudi', 'Neighbour', ans('Ragi', 'Thirty years', 'Forest', 'Stream', 'Road'), 4, [], 'confirmed', ago(112)),
        witness('W-16', 'Kethan', '9443300301', 72, 'Masinagudi', 'Same village', ans('Beans', 'Long time', 'Forest', 'Stream', 'Not sure'), 3, [], 'confirmed', ago(112, 15))
      ],
      visit: { date: ago(80, 10), status: 'done', doneAt: ago(80, 12) }, gs: { date: ago(70), decision: 'approved', present: 49, women: 19 },
      decision: { outcome: 'rejected', by: 'Sub-division, Gudalur', reason: 'Boundary not clear on the eastern side.', at: ago(6) } })
  ];

  const families = [['Chinnamma', '9488800019', 'Kotagiri'], ['Nanji', '9488800027', 'Kotagiri'], ['Bomman', '9488800036', 'Masinagudi'], ['Maadhan', '9486033120', 'Sholur'], ['Rangi', '9488800035', 'Sholur'], ['Jogi', '9488800038', 'Sholur'], ['Mari', '9488800043', 'Sholur'], ['Bellan', '9488800044', 'Sholur'], ['Kaali', '9488801987', 'Masinagudi']];
  families.forEach(([n, p, v]) => db.users.push(fam(n, p, v)));

  // seal everything in time order
  claims.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const c of claims) {
    db.claims.push(c);
    ledger.seal(db, c, 'form');
    for (const w of c.witnesses) ledger.seal(db, c, 'witness', w.id);
    if (c.fieldVisit.status === 'done') ledger.seal(db, c, 'field-report');
  }
  db.claims.sort((a, b) => a.id.localeCompare(b.id));

  // Call history: the filing call, each witness call and every automatic callback
  const mins = (a, b) => a * 60 + b;
  const ai = text => ({ who: 'ai', text });
  const me = text => ({ who: 'caller', text });
  const plusMin = (iso, m) => new Date(new Date(iso).getTime() + m * 60000).toISOString();
  let n = 0;
  for (const c of db.claims) {
    const f = c.form;
    const typeName = c.type === 'community' ? 'community forest rights claim' : 'land claim';
    db.calls.push({ id: 'C-s' + (++n), phone: c.claimantPhone, direction: c.filedVia === 'phone' ? 'in' : 'in', kind: 'claim', claimId: c.id,
      summary: (c.filedVia === 'phone' ? 'Filed ' : 'Claim filed with FRC · confirmed ') + typeName + ' ' + c.id, durationSec: mins(5, 40 + (n % 20)), at: c.createdAt,
      transcript: [ai('Vanakkam! This is Vana Saakshi. How can I help you today?'), me(c.type === 'community' ? 'Our village wants rights to graze and collect honey in the forest.' : 'I want papers for my family\'s land.'),
        { who: 'event', text: 'Understood: ' + typeName, type: 'ok' }, ai('First, what is your full name?'), me(f.name), ai('You said ' + f.name + '. Is that right?'), me('Yes.'),
        { who: 'event', text: 'All questions answered and read back', type: 'info' },
        ai(`How many years has your family used this land?`), me(`About ${f.years} years.`), ai(`You said ${f.years} years. Is that right?`), me('Yes.'),
        ai('Shall I submit it?'), me('Yes, submit.'), { who: 'event', text: `Claim ${c.id} sealed · filed to ${f.village} FRC · SMS sent`, type: 'big' },
        ai(`Your claim number is ${c.id}. Please ask two village elders to call this number as witnesses. I will call you when there is news.`)] });
    for (const w of c.witnesses) {
      db.calls.push({ id: 'C-s' + (++n), phone: w.phone, direction: 'in', kind: 'witness', claimId: c.id, witnessName: w.name,
        summary: `Gave witness for ${c.id} · ${w.score} of ${w.total} match`, durationSec: mins(3, 10 + (n % 40)), at: w.at,
        transcript: [me('I want to give witness for a land claim.'), ai('What is the claim number?'), me(c.id.slice(3)),
          ai(`Claim ${c.id} is for ${f.name} of ${f.village}. What is your name?`), me(w.name)].concat(
          (w.answers || []).flatMap(a => [ai(a.q), me(a.said)]),
          [{ who: 'event', text: `Witness check: ${w.score} of ${w.total} answers match · sealed · sent to officers`, type: w.score >= 4 ? 'ok' : 'warn' }]) });
    }
    const cbText = {
      3: `${c.witnesses.length} village elders have given witness for you. Next, officers will fix a date to visit your land.`,
      4: `The field visit is complete. The officers measured ${c.fieldVisit.areaAcres || ''} acres. Next, your claim goes to the Gram Sabha.`,
      5: 'Good news. The Gram Sabha approved your claim. It now goes to the sub-divisional committee.',
      6: 'The sub-divisional committee passed your claim. It is now with the district committee for the final decision.',
      7: 'Congratulations! The district committee approved your claim. Your land title will be given at the next Gram Sabha.'
    };
    const seen = new Set();
    for (const hh of c.history) {
      let text = null, reason = null;
      if (/Field visit fixed/.test(hh.note)) { text = `The officers will visit your land on ${new Date(c.fieldVisit.date).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })} at 10 am. Please be at your land.`; reason = 'Field visit date'; }
      else if (cbText[hh.stage] && !seen.has(hh.stage) && hh.stage >= 3) { text = cbText[hh.stage]; reason = hh.note; seen.add(hh.stage); }
      if (!text) continue;
      db.calls.push({ id: 'C-s' + (++n), phone: c.claimantPhone, direction: 'out', kind: 'callback', claimId: c.id,
        summary: `Callback: ${reason} · confirmed`, durationSec: 60 + (n % 50),
        at: plusMin(hh.stage === 3 && !/Field visit/.test(hh.note) && c.witnesses.length ? c.witnesses.map(w => w.at).sort().pop() : hh.at, 25),
        transcript: [ai(`Vanakkam ${f.name}. This is Vana Saakshi about your claim ${c.id}. ${text}`), me('Okay.'), { who: 'event', text: 'Answered and confirmed', type: 'ok' }] });
    }
    if (c.status === 'rejected') {
      db.calls.push({ id: 'C-s' + (++n), phone: c.claimantPhone, direction: 'out', kind: 'callback', claimId: c.id, summary: 'Callback: told about rejection and how to appeal · confirmed', durationSec: 95, at: plusMin(c.decision.at, 30),
        transcript: [ai(`Your claim ${c.id} was not accepted. The reason given is: ${c.decision.reason} You have 60 days to appeal, and I can help you.`), me('Please help me appeal.'), { who: 'event', text: 'FRC member alerted to help with the appeal', type: 'ok' }] });
    }
  }
  // a status call and a scheme call from Maadhan
  db.calls.push({ id: 'C-s' + (++n), phone: '9486033120', direction: 'in', kind: 'status', claimId: 'VS-2040', summary: 'Heard status of claim VS-2040', durationSec: 74, at: ago(3, 9),
    transcript: [ai('Vanakkam Maadhan. How can I help you today?'), me('What happened to my claim?'), ai('The Gram Sabha approved your claim. It is now with the sub-divisional committee.'), me('Okay, thank you.')] });
  db.calls.push({ id: 'C-s' + (++n), phone: '9486033120', direction: 'in', kind: 'scheme', claimId: null, summary: 'Asked about the Old Age Pension', durationSec: 132, at: ago(5, 18),
    transcript: [me('Can I get the old age pension?'), ai('Yes. At 71 you can apply for the Old Age Pension. I have sent the details by SMS, and your FRC member Ramesh will call you to help apply.')] });
  db.calls.sort((a, b) => a.at.localeCompare(b.at));
  return db;
}

module.exports = { build };
