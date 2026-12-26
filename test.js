// Auto-test de la correction : `node test.js`
const assert = require('assert');
const { normalize, check, ICAO } = require('./match.js');
const { read: readVol, escapeHTML: escapeVolHTML } = require('./vol.js');
const volLink = value => '#vol=' + Buffer.from(JSON.stringify(value)).toString('base64url');
const volData = { v: 1, titre: 'Pau → Biarritz', messages: [{ phase: 'Roulage · 14:00Z', freq: '118.700', texte: 'Biarritz Tour, F-HAFF, DR400, …' }] };
assert.deepStrictEqual(readVol(volLink(volData)), { present: true, data: volData }, 'lien de vol UTF-8');
assert.strictEqual(readVol(volLink(volData).slice(0, -4)).data, null, 'lien coupé');
assert.strictEqual(readVol(volLink({ ...volData, messages: Array(61).fill(volData.messages[0]) })).data, null, '60 messages au plus');
assert(readVol(volLink({ ...volData, messages: [{ ...volData.messages[0], texte: 'x'.repeat(400) }] })).data, '400 caractères acceptés');
assert.strictEqual(readVol(volLink({ ...volData, messages: [{ ...volData.messages[0], texte: 'x'.repeat(401) }] })).data, null, '401 caractères refusés');
const htmlVol = { ...volData, messages: [{ ...volData.messages[0], texte: '<img src=x onerror=alert(1)>' }] };
assert(!escapeVolHTML(readVol(volLink(htmlVol)).data.messages[0].texte).includes('<img'), 'le HTML reçu reste du texte');
console.log('fiche de vol OK');

const exp = ["Descending altitude 3000 feet QNH 1013, F-GBCD"];
assert(check("Descending altitude 3000 feet QNH 1013, F-GBCD", exp).pass);
assert(check("Foxtrot Golf Bravo Charlie Delta descending altitude three thousand feet QNH one zero one three", exp).pass);
assert(!check("Descending altitude 3000 feet QNH 1012, F-GBCD", exp).pass, 'mauvais QNH');
assert(!check("Descending altitude 3000 feet QNH 1013", exp).pass, 'indicatif manquant');
assert(check("Je roule point d'attente piste deux quatre via alpha F-GBCD", ["Je roule point d'attente piste 24 via Alfa, F-GBCD"]).pass);
assert(!check("Reçu F-GBCD", exp).pass);
assert.deepStrictEqual(normalize('three thousand five hundred feet'), ['3500', 'feet']);
assert.deepStrictEqual(normalize('FL100'), normalize('flight level one zero zero'));
assert(check('Contact Approach one one niner decimal two five, F-GBCD', ['Approach 119.25, F-GBCD']).pass === false); // mot en trop sur une réponse courte : refusé
assert(check('Approach one one niner decimal two five, F-GBCD', ['Approach 119.25, F-GBCD']).pass);


// Chaque réponse de référence doit passer, chaque mauvaise réponse du QCM doit échouer.
const fs = require('fs');
const [QUESTIONS, TERRAINS, NAV_REAL, PANNE_FAUX] = eval(['data.js', 'data-plus.js', 'data-lot2.js', 'data-lot3.js'].map(f => fs.readFileSync(__dirname + '/' + f, 'utf8')).join('\n') + ';[QUESTIONS, TERRAINS, NAV_REAL, PANNE_FAUX]');
for (const q of QUESTIONS.filter(q => !q.qcmOnly)) {
  q.answers.forEach(a => assert(check(a, q.answers).pass, 'référence refusée : ' + a));
  q.wrong.forEach(w => assert(!check(w, q.answers).pass, 'mauvaise réponse acceptée : ' + w));
}
console.log(QUESTIONS.length, 'exercices vérifiés');

const { radio, speakable } = require('./match.js');
assert.strictEqual(radio('F-GBCD, départ BALSI 6P'), 'Foxtrot Golf Bravo Charlie Delta, départ BALSI 6 Papa');
// exemples du Manuel DSNA p. 15-16
assert.strictEqual(speakable('QNH 1009, 3500 feet', 'en'), 'QNH one zero zero niner, three thousand five hundred feet');
assert.strictEqual(speakable('level 100, level 80, squawk 2000, QNH 1000', 'en'), 'level one hundred, level eight zero, squawk two thousand, QNH one thousand');
assert.strictEqual(speakable('Tower 118.100, Approach 118.050', 'en'), 'Tower one one eight decimal one, Approach one one eight decimal zero five zero');
assert.strictEqual(speakable('speed 200 knots, speed 250 knots', 'en'), 'speed two hundred knots, speed two five zero knots');
assert.strictEqual(speakable('Info 125,7', 'fr'), 'Info 125 décimale 7');
assert(check(radio('Roulons via Alfa, F-GBCD'), ['Roulons via Alfa, F-GBCD']).pass);
assert.strictEqual(radio('rappelez avant W D, puis E N.'), 'rappelez avant Whiskey Delta, puis Echo November.');
assert.deepStrictEqual(normalize("d'attente l'ILS j'atterris"), ['attente', 'ils', 'atterris']);
console.log('voix OK');

const { diffWords } = require('./match.js');
const ref = "Je descends altitude 3000 pieds QNH 1009, piste 32, F-GBCD";
assert.deepStrictEqual(diffWords("Je descends altitude 3000 pieds, piste 23, F-GBCD", ref).notes, ['QNH 1009 oublié', 'piste 32 → 23']);
assert.deepStrictEqual(diffWords("je descends altitude 3000 pieds QNH 1009 piste 32", ref).notes, ['indicatif oublié']);
assert.deepStrictEqual(diffWords(ref, ref).notes, []);
console.log('diff OK');

// ── Réalisme : chaque exercice reste juste après tirage aléatoire (indicatif complet ou abrégé) ──
global.normalize = normalize; global.check = check;
const R = require('./realism.js');
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let k = 0; k < 20; k++) for (const q of QUESTIONS.filter(q => q.regle !== 'alpha' && !q.qcmOnly && !q.elements)) {
  const cs = R.newCallsign(rnd), v = R.vary(q, { cs, shown: k % 2 ? R.abbrev(cs) : cs, rnd });
  v.answers.forEach(a => assert(check(a, v.answers, v.callsigns).pass, 'référence variée refusée : ' + a));
  v.wrong.forEach(w => assert(!check(w, v.answers, v.callsigns).pass, 'mauvaise réponse variée acceptée : ' + w + ' / ' + v.answers[0]));
  assert(!v.wrong.includes(v.answers[0]));
}
const v1 = R.vary({ atc: 'F-GBCD, roulez point d\'attente piste 24.', answers: ["Je roule point d'attente piste 24, F-GBCD"], wrong: ["Je roule point d'attente piste 42, F-GBCD"] },
  { cs: 'F-GXYZ', shown: 'F-YZ', rnd: () => 0.5 });
assert.strictEqual(v1.atc, "F-YZ, roulez point d'attente piste 91.".replace('91', v1.atc.match(/piste (\d\d)/)[1]));
assert.strictEqual(v1.wrong[0].match(/piste (\d\d)/)[1], [...v1.atc.match(/piste (\d\d)/)[1]].reverse().join(''), 'la mauvaise piste reste l’inversion');
assert(check("Je roule point d'attente piste " + v1.atc.match(/piste (\d\d)/)[1] + ', F-GXYZ', v1.answers, v1.callsigns).pass, 'indicatif complet accepté si abrégé');
assert.strictEqual(R.abbrev('F-GBCD'), 'F-CD');
assert.strictEqual(R.cutMessage('F-GBCD, roulez', rnd), null);
const cut = R.cutMessage("F-GBCD, roulez point d'attente piste 24 via Alfa.", () => 0);
assert.deepStrictEqual(cut, { heard: "F-GBCD, roulez point d'attente", word: "d'attente" });
const el = QUESTIONS.find(q => q.elements && q.lang === 'fr' && /Guéret, information Bravo/.test(q.answers[0]));
assert(R.gradeElements(el.answers[0], el.elements, ['fgbcd']).pass);
assert(R.gradeElements('Fox golf bravo charlie delta, DR 400, parking club, demande consignes de roulage pour Guéret, information bravo', el.elements, ['fgbcd']).pass);
assert.deepStrictEqual(R.gradeElements('F-GBCD, information Bravo, DR400, parking club, demande roulage pour Guéret', el.elements, ['fgbcd']).notes,
  ['ordre : « information ATIS » doit venir après « destination »']);
assert.deepStrictEqual(R.gradeElements('F-GBCD, DR400, demande roulage', el.elements, ['fgbcd']).notes, ['position manquant', 'destination manquant', 'information ATIS manquant']);
QUESTIONS.filter(q => q.elements).forEach(q => assert(R.gradeElements(q.answers[0], q.elements, ['fgbcd']).pass, 'premier appel de référence refusé : ' + q.answers[0]));
assert(check('Tower, F-GBCD, radio check one one eight decimal seven', ['Tower, F-GBCD, radio check 118.700']).pass);
console.log('réalisme OK');
assert(!/piste 24|runway 24/.test(R.vary(QUESTIONS.find(q => q.ctx === 'En finale piste 24.'), { cs: 'F-GXYZ', rnd: () => 0.5 }).ctx), 'situation variée');console.log('ctx OK');
{ const w = R.vary(QUESTIONS.find(q => q.ctx === 'Aligné piste 24.'), { cs: 'F-GXYZ', memo: { rw24: '13' } }); assert.strictEqual(w.atc, 'F-GXYZ, piste 13, autorisé décollage, vent 150 degrés 8 nœuds.'); console.log('vent OK'); }

// ── Apprentissage ──
global.MANUEL = p => `Manuel p. ${p}`; global.SERA = a => `SERA ${a}`; global.AFIS = p => `AFIS p. ${p}`;
const L = require('./learn.js');
let p = L.leitner(undefined, true, 0); assert.deepStrictEqual(p, [1, 0, 1, 1, L.DAY]);
p = L.leitner(p, true, 0); assert.strictEqual(p[3], 2); assert.strictEqual(p[4], 3 * L.DAY);
p = L.leitner(p, false, 5); assert.deepStrictEqual(p.slice(1), [1, 0, 0, 5]);
assert(L.isDueP([1, 0, 1], 10), 'ancienne progression = à revoir'); assert(!L.isDueP([1, 0, 1, 1, 100], 10));
const d1 = L.dailyPick(QUESTIONS, '2026-11-19').map(q => q.q || q.atc), d2 = L.dailyPick(QUESTIONS, '2026-11-19').map(q => q.q || q.atc);
assert.deepStrictEqual(d1, d2, 'défi identique pour tous'); assert.notDeepStrictEqual(d1, L.dailyPick(QUESTIONS, '2026-11-20').map(q => q.q || q.atc));
assert.deepStrictEqual(L.classify(['QNH 1009 oublié', 'piste 32 → 23', 'indicatif oublié', 'roulons → roule'], 'Roger'), ['roger', 'qnh', 'piste', 'indicatif', 'forme']);
assert.strictEqual(L.bilan({}, 10).reste, 40);
assert.deepStrictEqual(L.bilan({ qnh: 5, piste: 2, indicatif: 7, cap: 1 }, 60).top.map(t => t.n), [7, 5, 2]);
QUESTIONS.forEach(q => { const w = L.whyRules(q); assert(w.regles.length > 0); });
assert(L.whyRules(QUESTIONS.find(q => q.ctx === 'Aligné piste 24.')).regles.some(r => /SERA.8015/.test(r.src)));
assert.strictEqual(L.badges(QUESTIONS, {}, {}).length, 10);
console.log('apprentissage OK');
assert.strictEqual(L.bilan({ qnh: 3 }, 60).top[0].key, 'qnh');
assert(L.cible(QUESTIONS, 'qnh').length >= 4 && L.cible(QUESTIONS, 'qnh').every(q => /QNH/.test(q.atc + q.answers[0])));
assert(L.cible(QUESTIONS, 'indicatif').length > 50);
console.log('ciblé OK');

// ── Lot 3 : terrains réels, météo réelle, navigation, parcours ──
assert.strictEqual(R.bestRunway(['13', '31'], 240), '31'); assert.strictEqual(R.bestRunway(['13', '31'], 'VRB'), '13');
assert.strictEqual(R.bestRunway(['02', '20'], 10), '02'); assert.strictEqual(R.bestRunway(['09', '27'], 350), '27');
const pau = TERRAINS.find(t => t.icao === 'LFBP');
{ const q = QUESTIONS.find(q => q.ctx === 'Aligné piste 24.' && !q.cat);
  const w = R.realTerrain(R.vary(q, { cs: 'F-GXYZ', memo: { rw24: '31' } }), pau, { wdir: 240, wspd: 10, qnh: 1009 });
  assert.strictEqual(w.atc, 'F-GXYZ, piste 31, autorisé décollage, vent 240 degrés 10 nœuds.'); assert.strictEqual(w.st, 'Pau Tour 124,155');
  assert.strictEqual(R.realTerrain(q, pau, { wspd: 0, qnh: 1009 }).atc, 'F-GBCD, piste 24, autorisé décollage, vent calme.'); }
const WX = [null, { wdir: 240, wspd: 10, qnh: 1009 }, { wdir: 300, wspd: 15, gust: 27, qnh: 1015 }, { wdir: 'VRB', wspd: 3, qnh: 1021 }, { wdir: 0, wspd: 0, qnh: 998 }, { wdir: 90, wspd: 25, qnh: 1012 }];
let nt = 0;
for (const t of TERRAINS) for (const wx of WX) for (const q of QUESTIONS.filter(q => q.regle !== 'alpha' && !q.qcmOnly && !q.elements)) {
  const memo = {}, des = R.bestRunway(t.pistes, wx?.wdir); memo.rw24 = memo.rw32 = memo.rw12 = des.slice(0, 2); // comme app.js
  const v = R.realTerrain(R.vary(q, { cs: 'F-GXYZ', rnd, memo }), t, wx, 'Golf', des, nt);
  if (/[LR]$/.test(des) && !/afis|atis/.test(q.cat || '') && !q.dest && /\b(piste|runway) \d\d\b/.test(q.atc) && /\b(piste|runway) 24\b/.test(q.atc)) assert(/(piste|runway) \d\d (gauche|droite|left|right)/.test(v.atc), 'piste parallèle : ' + v.atc);
  v.answers.forEach(a => assert(check(a, v.answers, v.callsigns).pass, 'référence (terrain réel) refusée : ' + a));
  v.wrong.forEach(w => assert(!check(w, v.answers, v.callsigns).pass, `mauvaise réponse (terrain réel ${t.icao}) acceptée : ${w} / ${v.answers[0]}`));
  if (wx?.qnh && !q.dest && /QNH/.test(q.atc) && !/afis|atis/.test(q.cat || '')) assert(v.atc.includes('QNH ' + wx.qnh) || v.wrong.some(w => w.includes('QNH ' + wx.qnh)), 'QNH réel : ' + v.atc);
  nt++;
}
assert(!R.realTerrain(QUESTIONS.find(q => q.cat === 'afis' && /Saint-Exémery/.test(q.answers[0])), pau, WX[1]).answers[0].includes('Pau'), 'AFIS reste fictif');
console.log(nt, 'exercices vérifiés sur terrains réels');
for (const l of ['fr', 'en']) { const n = QUESTIONS.filter(q => q.cat === 'nav' && q.lang === l).map(q => q.nav); assert.deepStrictEqual(n, n.map((_, i) => i + 1)); }
{ const ls = L.parcours(QUESTIONS, {}); assert(ls[0].open && !ls[1].open && ls[0].titre === 'Alphabet OACI');
  const pr = {}; ls[0].qs.forEach(q => { pr[q.id = q.id || Math.random()] = [1, 0, 1]; });
  const ls2 = L.parcours(QUESTIONS, pr); assert(ls2[1].open && !ls2[2].open && ls2[0].pct === 1); }
console.log('lot 3 OK');

// ── QCM piégeux : 3 pièges distincts, tous refusés par la correction ──
let ntr = 0;
for (let k = 0; k < 10; k++) for (const q of QUESTIONS.filter(q => q.atc && !q.q && !q.elements)) {
  const cs = R.newCallsign(rnd), shown = k % 2 ? R.abbrev(cs) : cs, v = R.trickyWrongs(R.vary(q, { cs, shown, rnd }), shown, rnd);
  assert.strictEqual(new Set(v.wrong).size, 3, 'pièges en double : ' + v.wrong);
  v.wrong.forEach(w => assert(!check(w, v.answers, v.callsigns).pass, 'piège accepté : ' + w + ' / ' + v.answers[0]));
  if (v.wrong.some(w => !q.wrong.includes(w.split(shown).join('F-GBCD')))) ntr++;
}
assert(ntr > 1000, 'pièges générés : ' + ntr);
{ const t = R.trickyWrongs(R.vary(QUESTIONS.find(q => q.ctx === 'Aligné piste 24.' && !q.cat), { cs: 'F-GXYZ', values: false }), 'F-GXYZ', () => 0.3);
  assert(t.wrong.includes('Piste 42, je décolle, F-GXYZ') && t.wrong.includes('Je décolle, F-GXYZ'), t.wrong.join(' | ')); }
assert(!check('Je rappelle base main droite piste 24, F-GBCD', ['Je rappelle vent arrière main droite piste 24, F-GBCD']).pass, 'branche du circuit');
assert(!check("Je maintiens après point d'attente piste 24, F-GBCD", ["Je maintiens avant point d'attente piste 24, F-GBCD"]).pass, 'avant / après');
console.log(ntr, 'QCM piégeux OK');

// ── ATIS réel construit depuis le METAR ──
{ const t = { radio: 'Pau', icao: 'LFBP' };
  const a = R.atisFromMetar('METAR LFBP 191000Z AUTO 24010KT 200V270 9999 FEW064 16/05 Q1009 NOSIG', t, '31', 'fr');
  assert.strictEqual(a.text, "Bonjour, ici Pau information Yankee, enregistrée à 1000 UTC. Piste en service 31. Niveau de transition 70. Vent 240 degrés 10 nœuds. Visibilité 10 kilomètres. Nuages peu 6400 pieds. Température 16, point de rosée 5. QNH 1009. Tendance NOSIG. Informez Pau dès le premier contact que vous avez reçu l'information Yankee.");
  assert.strictEqual(R.atisFromMetar('METAR LFBP 191800Z 00000KT CAVOK M02/M05 Q0998 TEMPO 4000 RA', t, '13', 'en').text,
    'Good evening, this is Pau information Golf, recorded at 1800 UTC. Runway in use 13. Transition level 70. Wind calm. CAVOK. Temperature minus 2, dew point minus 05. QNH 998. Inform Pau on initial contact you have received information Golf.');
  assert.strictEqual(R.atisFromMetar('METAR LFBP 191000Z VRB03KT 9999 FEW030 12/05 Q1010', t, '31', 'fr'), null, 'vent variable : pas de formulation');
  assert.strictEqual(R.atisFromMetar('METAR LFBP 191000Z 24010KT 0400 R13/0550N FG VV002 05/05 Q1020', t, '31', 'fr'), null, 'RVR : pas d’ATIS');
  console.log('ATIS réel OK'); }

// ── Choix de l'ATIS réel : trois mauvaises réponses distinctes, plausibles et refusées, sur chaque terrain ──
for (const t of TERRAINS) for (const piste of t.pistes) for (const raw of [
  'METAR X 191000Z 06010KT 9999 FEW030 12/05 Q1013 NOSIG', 'METAR X 191000Z 31025G35KT CAVOK 02/M01 Q0998', 'METAR X 191000Z 00000KT 9999 FEW030 12/05 Q1011']) {
  const a = R.atisFromMetar(raw, t, piste, 'fr'), ch = R.atisChoices(a, t.pistes);
  for (const [k, ans] of [['letter', a.letter], ['piste', a.piste], ['qnh', a.qnh], ['wind', a.wind]]) {
    if (!ans) { assert(!ch[k]); continue; }
    assert.strictEqual(new Set(ch[k]).size, 3, `${t.icao} ${k} : ${ch[k]}`);
    ch[k].forEach(w => assert(!check(w, [ans]).pass, `${t.icao} ${k} : ${w} accepté pour ${ans}`));
  }
  ch.piste.forEach(p => assert(parseInt(p) >= 1 && parseInt(p) <= 36, 'piste plausible ' + p));
}
console.log('choix ATIS OK');
{ const h = s => [...s].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7); // même calcul que app.js
  const ids = QUESTIONS.map(q => h([q.lang, q.regle, q.atc, q.q, q.ctx, ...(q.nav ? [q.nav] : [])].join('|')).toString(36));
  assert.strictEqual(new Set(ids).size, ids.length, 'identifiants en double'); console.log('identifiants uniques OK'); }

// ── Terrain réel : piste préférentielle, fréquences dans les messages, Sol, lettre d'ATIS, premier appel ──
{ const nantes = TERRAINS.find(t => t.icao === 'LFRS'), pau = TERRAINS.find(t => t.icao === 'LFBP');
  assert.strictEqual(R.bestRunway(nantes.pistes, 210, 4, nantes.pref), '03', '4 kt de vent arrière : piste 03');
  assert.strictEqual(R.bestRunway(nantes.pistes, 210, 8, nantes.pref), '21', '8 kt de vent arrière : piste 21');
  assert.strictEqual(R.bestRunway(nantes.pistes, 'VRB', 3, nantes.pref), '03');
  const appr = QUESTIONS.find(q => q.atc === 'F-GBCD, contactez Tour 118,7.'), v = R.realTerrain(appr, pau, null, 'Golf');
  assert.strictEqual(v.atc, 'F-GBCD, contactez Tour 124,155.'); assert(v.wrong.includes('Tour 124,515, F-GBCD'));
  const en = R.realTerrain(QUESTIONS.find(q => q.atc === 'F-GBCD, contact Tower 118.700.'), pau, null, 'Golf');
  assert.strictEqual(en.answers[0], 'Tower 124.155, F-GBCD'); assert(!check(en.wrong[1], en.answers).pass);
  assert.strictEqual(R.realTerrain(QUESTIONS.find(q => q.atc === "F-GBCD, roulez point d'attente piste 24 via Alfa." && !q.cat), pau).st, 'Pau Sol 121,755');
  for (const t of TERRAINS) for (const q of QUESTIONS.filter(q => q.elements)) {
    const r = R.realTerrain(q, t, null, 'Golf');
    assert(R.gradeElements(r.answers[0], r.elements, ['fgbcd']).pass, `premier appel ${t.icao} refusé : ${r.answers[0]}`);
    if (/information/.test(q.answers[0])) assert(/information Golf/.test(r.answers[0]), r.answers[0]);
  }
  console.log('terrain réel (fréquences, Sol, ATIS, premier appel) OK'); }

assert.strictEqual(R.atisFromMetar('METAR LFBP 191930Z AUTO 27008KT 9999 BKN068/// BKN094/// ///TCU 12/08 Q1013 TEMPO 26015G25KT', { radio: 'Pau' }, '31', 'fr').text,
  "Bonsoir, ici Pau information Hotel, enregistrée à 1930 UTC. Piste en service 31. Niveau de transition 60. Vent 270 degrés 8 nœuds. Visibilité 10 kilomètres. Nuages fragmenté 6800 pieds, fragmenté 9400 pieds, cumulonimbus bourgeonnant. Température 12, point de rosée 8. QNH 1013. Informez Pau dès le premier contact que vous avez reçu l'information Hotel.");
console.log('ATIS station automatique OK');

// ── Cartes VAC et AIP : sens du tour de piste, point d'entrée, approche / information, horaires, rafales ──
{ const pau = TERRAINS.find(t => t.icao === 'LFBP'), bz = TERRAINS.find(t => t.icao === 'LFBZ'), ly = TERRAINS.find(t => t.icao === 'LFLY');
  const vent = QUESTIONS.find(q => q.atc === 'F-GBCD, entrez vent arrière main droite piste 24, rappelez vent arrière.');
  const v13 = R.realTerrain(R.vary(vent, { cs: 'F-GXYZ', memo: { rw24: '13' } }), pau, null, null, '13');
  assert.strictEqual(v13.atc, 'F-GXYZ, entrez vent arrière main gauche piste 13, rappelez vent arrière.');
  assert(v13.wrong.includes('Je rappelle vent arrière main droite piste 13, F-GXYZ'), 'le piège garde le sens opposé');
  const v31 = R.realTerrain(R.vary(vent, { cs: 'F-GXYZ', memo: { rw24: '31' } }), pau, null, null, '31');
  assert.strictEqual(v31.atc, 'F-GXYZ, entrez vent arrière main droite piste 31, rappelez vent arrière.');
  const arr = QUESTIONS.find(q => q.elements && q.lang === 'fr' && /Guéret à Saint-Exémery/.test(q.answers[0]));
  const a31 = R.realTerrain(arr, pau, null, 'Golf', '31');
  assert.strictEqual(a31.answers[0], 'F-GBCD, DR400, VFR de Guéret à Pau-Pyrénées pour atterrissage, 2500 pieds, estimé NE à 05, information Golf');
  assert(R.gradeElements(a31.answers[0], a31.elements, ['fgbcd']).pass);
  assert(/estimé E à 05/.test(R.realTerrain(arr, ly, null, 'Golf', '16').answers[0]) === false);
  const info = R.realTerrain(QUESTIONS.find(q => q.atc === 'F-GBCD, contactez Info 125,7.' && !q.cat), pau);
  assert.strictEqual(info.atc, 'F-GBCD, contactez Pyrénées Information 126,530.'); assert.strictEqual(info.answers[0], 'Pyrénées Information 126,530, F-GBCD');
  assert(!check(info.wrong[2], info.answers).pass, info.wrong[2]);
  assert.strictEqual(R.realTerrain(QUESTIONS.find(q => q.st === 'Approche 120,850'), pau).st, 'Pyrénées Approche 128,805');
  assert.strictEqual(R.realTerrain(QUESTIONS.find(q => q.st === 'Approche 120,850'), ly).st, 'Approche 120,850', 'pas d’approche dans l’AIP de Bron : fictive');
  const ra = R.realTerrain(QUESTIONS.find(q => q.ctx === 'Aligné piste 24.' && !q.cat), pau, { wdir: 300, wspd: 15, gust: 27, qnh: 1015 });
  assert(/vent 300 degrés 15 nœuds, rafales 27 nœuds\./.test(ra.atc), ra.atc);
  assert(R.atsOpen(pau, new Date('2026-11-19T23:30Z')));
  assert(!R.atsOpen(bz, new Date('2026-11-19T23:00Z')) && R.atsOpen(bz, new Date('2026-11-19T12:00Z')));
  assert(R.atsOpen(bz, new Date('2026-07-01T04:30Z')) && !R.atsOpen(bz, new Date('2026-07-01T04:10Z')), 'heure d’été : une heure plus tôt');
  assert(R.atsOpen(TERRAINS.find(t => t.icao === 'LFBT'), new Date('2026-11-19T00:30Z')), 'plage de nuit 2330-0200');
  assert(!R.atsOpen(ly, new Date('2026-11-22T06:00Z')) && R.atsOpen(ly, new Date('2026-11-23T06:00Z')), 'Bron : dimanche 0700, lundi 0530');
  console.log('VAC, AIP, horaires, rafales OK'); }

// ── Trafic réel (OpenSky) mis en forme d'information de trafic ──
{ const own = { lat: 43.38, lon: -0.42, hdg: 310, alt: 1600 };
  // avion 4 NM au nord-ouest... calculé : à 300° vrai, 4 NM, 2600 ft, route 040 (vers la droite)
  const lat = 43.38 + 4 * Math.cos(300 * Math.PI / 180) / 60, lon = -0.42 + 4 * Math.sin(300 * Math.PI / 180) / 60 / Math.cos(43.38 * Math.PI / 180);
  const t = R.trafficInfo(own, ['3c', 'HOP7496 ', 'France', 0, 0, lon, lat, 2600 / 3.28084, false, 60, 40], 'fr');
  assert.strictEqual(t.text, 'trafic 12 heures, 4 nautiques, gauche vers droite, 1000 pieds plus haut');
  assert.strictEqual(R.trafficInfo(own, ['3c', 'X', '', 0, 0, lon, lat, 1650 / 3.28084, false, 60, 130], 'en').text, "traffic 12 o'clock, 4 miles, opposite direction, same level");
  assert.strictEqual(R.trafficInfo(own, ['3c', 'X', '', 0, 0, lon, lat, 600, true, 0, 0], 'fr'), null, 'au sol');
  assert.strictEqual(R.trafficInfo(own, ['3c', 'X', '', 0, 0, lon + 1, lat, 600, false, 60, 0], 'fr'), null, 'trop loin');
  const right = R.trafficInfo({ ...own, hdg: 0 }, ['3c', 'X', '', 0, 0, -0.42 + 3 / 60 / Math.cos(43.38 * Math.PI / 180), 43.38, 1000 / 3.28084, false, 150, 270], 'fr');
  assert.strictEqual(right.text, 'trafic 3 heures, 3 nautiques, droite vers gauche, rapide, 600 pieds plus bas');
  const tr = QUESTIONS.find(q => q.cat === 'trafic' && q.lang === 'fr' && q.atc);
  ['Je surveille, F-GBCD', 'Roger, je regarde, F-GBCD'].forEach(a => assert(check(a, tr.answers).pass));
  console.log('trafic réel OK'); }

// ── Lot 4 : niveau de transition, nuit, approches publiées, nouveaux terrains, prononciation ──
{ assert.deepStrictEqual([1030, 1013, 1012, 990].map(q => R.transitionLevel(q)), [60, 60, 70, 70]);
  assert(Math.abs(R.sunElevation(43.38, -0.42, new Date(Date.UTC(2026, 5, 21, 12))) - 70) < 1, 'midi solaire au solstice à Pau');
  assert(R.isNight([43.38, -0.42], new Date('2026-11-25T22:00Z')) && !R.isNight([43.38, -0.42], new Date('2026-11-25T12:00Z')));
  assert(!R.isNight([43.38, -0.42], new Date('2026-11-25T16:50Z')), 'crépuscule civil : pas encore la nuit juste après le coucher');
  const T = icao => TERRAINS.find(t => t.icao === icao);
  const ils = QUESTIONS.find(q => q.atc === 'F-GBCD, autorisé approche ILS piste 32.');
  const p31 = R.realTerrain(R.vary(ils, { cs: 'F-GXYZ', memo: { rw32: '31' } }), T('LFBP'), null, null, '31');
  assert.strictEqual(p31.atc, 'F-GXYZ, autorisé approche ILS piste 31.'); assert(/LOC PYR 110,1/.test(p31.ctx), p31.ctx);
  const n03 = R.realTerrain(R.vary(ils, { cs: 'F-GXYZ', memo: { rw32: '03' } }), T('LFRS'), null, null, '03');
  assert.strictEqual(n03.answers[0], 'Autorisé approche ILS Z piste 03, F-GXYZ');
  const a11 = R.realTerrain(R.vary(ils, { cs: 'F-GXYZ', memo: { rw32: '11' } }), T('LFBA'), null, null, '11');
  assert(a11.noAppr, 'Agen 11 : aucune approche publiée');
  const en = QUESTIONS.find(q => q.atc === 'F-GBCD, cleared ILS approach runway 32.');
  assert.strictEqual(R.realTerrain(R.vary(en, { cs: 'F-GXYZ', memo: { rw32: '29' } }), T('LFBA'), null, null, '29').atc, 'F-GXYZ, cleared RNP approach runway 29.');
  const tl = R.realTerrain(QUESTIONS.find(q => /niveau de transition 60/.test(q.atc)), T('LFBD'), { wdir: 240, wspd: 5, qnh: 1005 });
  assert(/niveau de transition 70/.test(tl.atc), tl.atc);
  const sol = QUESTIONS.find(q => q.st === 'Sol 121,800' && q.lang === 'fr');
  assert.strictEqual(R.realTerrain(sol, T('LFBA')).st, 'Agen Tour 121,305', 'Agen : pas de Sol publié');
  assert.strictEqual(R.realTerrain(sol, T('LFBD')).st, 'Mérignac Sol 121,905');
  assert(R.atsOpen(T('LFBA'), new Date('2026-11-25T10:00Z')) && !R.atsOpen(T('LFBA'), new Date('2026-11-28T11:30Z')), 'Agen : coupure du samedi midi');
  assert(R.atsOpen(T('LFMP'), new Date('2026-11-28T19:00Z')) && !R.atsOpen(T('LFMP'), new Date('2026-11-28T20:00Z')), 'Perpignan : samedi 1930');
  for (const t of TERRAINS) for (const r of Object.keys(t.appr || {})) assert(t.pistes.includes(r), `${t.icao} ${r}`);
  assert.strictEqual(speakable("traffic 11 o'clock, 4 miles", 'en'), "traffic eleven o'clock, four miles");
  console.log('niveau de transition, nuit, approches publiées, nouveaux terrains OK'); }

// ── Lot 5 : pistes parallèles, SID, A/A, VFR spécial, panne radio, navigations réelles ──
{ assert.strictEqual(R.rwyName('32R', false), '32 droite'); assert.strictEqual(R.rwyName('12L', true), '12 left'); assert.strictEqual(R.rwyName('13', false), '13');
  assert.strictEqual(R.kt('vent 240 degrés 1 nœuds, rafales 11 nœuds'), 'vent 240 degrés 1 nœud, rafales 11 nœuds');
  assert.strictEqual(R.bestRunway(['32R', '14L'], 150, 10), '14L');
  for (const t of TERRAINS) {
    for (const k of ['appr', 'sid', 'circuit']) for (const r of Object.keys(t[k] || {})) assert(t.pistes.includes(r), `${t.icao} ${k} ${r}`);
    for (const [, v, c] of t.svfr || []) assert(v >= 800 && c >= 0);
    for (const k of Object.keys(t.panne || {})) assert(PANNE_FAUX[k] && t.panne[k].length === 2, `${t.icao} panne ${k}`);
  }
  for (const [id, r] of Object.entries(NAV_REAL)) {
    const A = TERRAINS.find(t => t.icao === r.from), B = TERRAINS.find(t => t.icao === r.to);
    assert.deepStrictEqual(Object.keys(r.dep).sort(), [...A.pistes].sort(), `${id} : un départ par piste`);
    if (!Array.isArray(r.arr)) assert.deepStrictEqual(Object.keys(r.arr).sort(), [...B.pistes].sort(), `${id} : une arrivée par piste`);
  }
  const sidQ = QUESTIONS.find(q => /BALSI 6P/.test(q.atc) && q.lang === 'fr'), T = i => TERRAINS.find(t => t.icao === i);
  assert(/départ SOVOS 2V\b/.test(R.realTerrain(sidQ, T('LFBP'), null, null, '31').atc));
  assert(R.realTerrain(sidQ, T('LFBA'), null, null, '29').noSid, 'Agen : pas de SID');
  const al = QUESTIONS.find(q => q.ctx === 'Aligné piste 24.' && !q.cat);
  const t32 = R.realTerrain(R.vary(al, { cs: 'F-GXYZ', memo: { rw24: '32' } }), T('LFBO'), null, null, '32R');
  assert.strictEqual(t32.atc, 'F-GXYZ, piste 32 droite, autorisé décollage, vent 340 degrés 8 nœuds.');
  const a = R.atisFromMetar('METAR X 191000Z 31010KT 9999 FEW030 12/05 Q1013 NOSIG', T('LFMT'), '30R', 'en');
  assert(/Runway in use 30 right\./.test(a.text) && a.piste === '30 right' && R.atisChoices(a, T('LFMT').pistes).piste.includes('30 left'));
  console.log('pistes parallèles, SID, VFR spécial, panne radio, navigations réelles OK'); }

// ── Lot 6 : TAF, provenance, hors ligne ──
{ const taf = { validTimeFrom: 1000, validTimeTo: 100000, fcsts: [
    { timeFrom: 1000, timeTo: 50000, visib: '6+', clouds: [{ cover: 'BKN', base: 4000 }] },
    { fcstChange: 'TEMPO', probability: 40, timeFrom: 1000, timeTo: 20000, visib: 2.49, clouds: [{ cover: 'BKN', base: 1200 }] },
    { fcstChange: 'BECMG', timeFrom: 60000, timeTo: 100000, visib: 1.5, clouds: [] }] };
  assert.deepStrictEqual([5000, 30000, 70000, 200000].map(t => R.tafAt(taf, t)), ['temporaire', 'vfr', 'durable', 'hors']);
  const pau = TERRAINS.find(t => t.icao === 'LFBP');
  assert.deepStrictEqual(R.entryPoint(pau, '13', 'S'), ['SW', 2500]); assert.deepStrictEqual(R.entryPoint(pau, '31', 'N'), ['NE', 2500]);
  assert.deepStrictEqual(R.entryPoint(TERRAINS.find(t => t.icao === 'LFBD'), '23', 'S'), ['S', undefined]);
  const arr = QUESTIONS.find(q => q.elements && q.lang === 'fr' && /Guéret à Saint-Exémery/.test(q.answers[0]));
  const s13 = R.realTerrain(arr, pau, null, 'Golf', '13', 0, 'S');
  assert(/estimé SW à 05/.test(s13.answers[0]) && /2500 pieds/.test(s13.answers[0]) && /arrivée du sud/.test(s13.ctx), s13.answers[0]);
  const fs = require('fs'), sw = fs.readFileSync(__dirname + '/sw.js', 'utf8');
  for (const f of sw.match(/CORE = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map(x => x.slice(1, -1))) if (f !== './') assert(fs.existsSync(__dirname + '/' + f), 'hors ligne : ' + f);
  console.log('TAF, provenance, hors ligne OK'); }

// ── Lot 7 : progression et maintien des compétences ──
{ assert.deepStrictEqual(L.elemsOf('Piste 24, je décolle, F-GBCD'), ['indicatif', 'piste']);
  assert.deepStrictEqual(L.elemsOf('QNH 1013, transpondeur 7021, F-GBCD'), ['indicatif', 'qnh', 'transpondeur']);
  const ic = QUESTIONS.filter(q => q.cat === 'intercept');
  assert(ic.length >= 15 && ic.every(q => /SERA\.11015/.test(q.src) && q.qcmOnly && !q.wrong.includes(q.answers[0])));
  assert(ic.some(q => /121,5 MHz/.test(q.answers[0])) && ic.some(q => /^7700/.test(q.answers[0])));
  const im = QUESTIONS.filter(q => q.cat === 'imprevu');
  assert(im.length === 6 && im.every(q => /Manuel/.test(q.src)));
  const hold = im.find(q => q.lang === 'fr' && /attendez à vue/.test(q.atc));
  const h = R.realTerrain(hold, TERRAINS.find(t => t.icao === 'LFBD'), null, null, '23', 0, 'S');
  assert(/verticale S\./.test(h.atc) && /verticale S,/.test(h.answers[0]), h.atc);
  const titres = L.parcours(QUESTIONS, {}).map(l => l.titre);
  assert(titres.includes('Imprévus en vol') && titres.includes('Interception'));
  console.log('niveau, éléments, imprévus, interception OK'); }

// Lot 8 : série de classe — même graine, même tirage ; graines différentes, tirages différents
{ const { seeded } = require('./learn.js');
  const a = seeded(12345), b = seeded(12345), c = seeded(54321);
  const A = Array.from({ length: 50 }, a), B = Array.from({ length: 50 }, b), C = Array.from({ length: 50 }, c);
  assert.deepStrictEqual(A, B, 'même graine : même suite');
  assert.notDeepStrictEqual(A, C, 'graines différentes : suites différentes');
  assert(A.every(x => x >= 0 && x < 1), 'tirage dans [0, 1[');
  const melange = r => [...Array(20).keys()].sort(() => r() - 0.5).join(',');
  assert.strictEqual(melange(seeded(7)), melange(seeded(7)), 'même ordre de série pour toute la classe');
  console.log('série de classe OK'); }
