// Emberfall Ledger — a complete roguelike deckbuilder in the browser.
// Climb eight floors of a burning counting-house: pick a path on the map,
// fight with a hand of cards against enemies whose intents you can read,
// draft new cards, rest, shop, gamble on events, and settle the final
// account with the Burning Accountant. Mouse and keyboard both play;
// ?seed=N makes a run reproducible, ?shot=… stages screenshots.
import { CARDS, STARTER_DECK, RELICS, ENEMIES, EVENTS, POTIONS } from './data.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
let seed = Number(params.get('seed')) || (Date.now() % 100000);
let rngState = seed >>> 0;
function rnd() { // mulberry32
  rngState = (rngState + 0x6D2B79F5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = arr => arr[Math.floor(rnd() * arr.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// ---------- sound (tiny WebAudio blips, no assets) ----------
let audio = null, soundOn = true;
function blip(freq, dur = 0.09, type = 'triangle', gain = 0.05) {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch { /* sound is optional */ }
}
const sfx = { card: () => blip(660), hit: () => blip(180, .12, 'sawtooth', .06),
  block: () => blip(320, .1, 'square', .04), coin: () => { blip(990); setTimeout(() => blip(1320), 70); },
  hurt: () => blip(120, .16, 'sawtooth', .07), win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, .16), i * 110)) };

// ---------- run state ----------
let S = null;          // whole run
let screen = 'title';  // title | map | battle | reward | rest | shop | event | treasure | end
let B = null;          // battle state
let overlay = null;    // 'deck' | 'help' | 'upgrade' | 'remove' | null
let shopStock = null, eventNow = null, rewardNow = null, endInfo = null;
let floaters = [];     // {where:'hero'|enemyId, text, color}

function newRun() {
  rngState = seed >>> 0;
  S = { hp: 72, maxHp: 72, gold: 55, deck: STARTER_DECK.map(id => ({ id, up: false })),
        relics: [], potions: ['fire'], floor: -1, nodeId: null, map: buildMap(),
        kills: 0, battles: 0, cardsPlayed: 0, revived: false, seed };
  screen = 'map'; B = null; overlay = null;
  log0 = [`The counting-house is burning. Eight floors up, the Burning Accountant waits. Seed ${seed}.`];
  save();
}
let log0 = [];

function buildMap() {
  const plan = [
    ['battle', 'battle', 'battle'],
    ['battle', 'event', 'battle'],
    ['battle', 'rest', 'shop'],
    ['elite', 'battle', 'event'],
    ['rest', 'battle', 'shop'],
    ['elite', 'treasure', 'battle'],
    ['rest', 'battle'],
    ['boss'],
  ];
  const floors = plan.map((types, f) => shuffle(types.slice()).map((type, i) =>
    ({ id: `f${f}n${i}`, floor: f, type, next: [], done: false })));
  for (let f = 0; f < floors.length - 1; f++) {
    const cur = floors[f], nxt = floors[f + 1];
    cur.forEach((node, i) => {
      const centre = Math.round(i * (nxt.length - 1) / Math.max(1, cur.length - 1));
      node.next.push(nxt[centre].id);
      if (rnd() < 0.55) { const other = nxt[ri(0, nxt.length - 1)].id; if (!node.next.includes(other)) node.next.push(other); }
    });
    // every next-floor room must be reachable from somewhere
    nxt.forEach(n => { if (!cur.some(c => c.next.includes(n.id))) pick(cur).next.push(n.id); });
  }
  return floors;
}
const allNodes = () => S.map.flat();
const nodeById = id => allNodes().find(n => n.id === id);
function reachableIds() {
  if (!S.nodeId) return S.map[0].map(n => n.id);
  const cur = nodeById(S.nodeId);
  return cur && cur.done ? cur.next : [];
}
const hasRelic = id => S.relics.includes(id);
function gainRelic(id) { if (id && !hasRelic(id)) { S.relics.push(id); return RELICS[id]; } return null; }
function randomRelic() { const pool = Object.keys(RELICS).filter(id => !hasRelic(id)); return pool.length ? gainRelic(pick(pool)) : null; }
function heal(n) { S.hp = Math.min(S.maxHp, S.hp + n); }
function save() { if (!SHOT && S) try { localStorage.setItem('emberfall-run', JSON.stringify(S)); } catch {} }
function loadSave() { try { const raw = localStorage.getItem('emberfall-run'); return raw ? JSON.parse(raw) : null; } catch { return null; } }

// ---------- cards ----------
function cardDef(card) {
  const base = CARDS[card.id];
  return card.up ? { ...base, ...base.up } : base;
}
function cardText(card) {
  const d = cardDef(card);
  return d.text.replace('{d}', d.dmg ?? '').replace('{b}', d.block ?? '')
    .replace('{n}', d.burn ?? d.draw ?? d.vuln ?? d.weak ?? d.energy ?? d.heal ??
      d.thorns ?? d.strength ?? d.plated ?? d.combust ?? d.healPerKill ?? '');
}
function cardHTML(card, opts = {}) {
  const d = cardDef(card);
  const cls = ['card', d.type, opts.selected ? 'selected' : '', opts.unplayable ? 'unplayable' : ''].join(' ');
  const attrs = opts.attrs || '';
  return `<button class="${cls}" ${attrs} aria-label="${esc(d.name)}${card.up ? ' upgraded' : ''}, cost ${d.cost}. ${esc(cardText(card))}">
    <span class="cost">${d.cost}</span><h3>${esc(d.name)}${card.up ? '+' : ''}</h3>
    <div class="type">${d.type} · ${d.rarity}</div><div class="art">${d.icon}</div>
    <p>${esc(cardText(card))}</p>${opts.key ? `<span class="key">${opts.key}</span>` : ''}</button>`;
}
function draftChoices(n) {
  const pool = Object.keys(CARDS).filter(id => CARDS[id].rarity !== 'starter');
  const weighted = [];
  for (const id of pool) {
    const w = CARDS[id].rarity === 'rare' ? 1 : CARDS[id].rarity === 'uncommon' ? 3 : 6;
    for (let i = 0; i < w; i++) weighted.push(id);
  }
  const out = [];
  while (out.length < n) { const id = pick(weighted); if (!out.includes(id)) out.push(id); }
  return out.map(id => ({ id, up: false }));
}

// ---------- battle ----------
function encounterFor(node) {
  const f = node.floor;
  if (node.type === 'boss') return ['boss'];
  if (node.type === 'elite') return [pick(f >= 5 ? ['knight', 'dragon'] : ['golem', 'cultist', 'knight'])];
  const early = [['moth'], ['imp'], ['moth', 'wisp'], ['hound']];
  const mid = [['hound', 'moth'], ['spider', 'imp'], ['cultist'], ['golem'], ['wisp', 'wisp', 'moth']];
  const late = [['knight', 'wisp'], ['dragon'], ['spider', 'hound'], ['cultist', 'imp'], ['golem', 'moth']];
  return pick(f <= 1 ? early : f <= 4 ? mid : late).slice();
}
function startBattle(node) {
  const scale = 1 + node.floor * 0.06;
  B = { nodeId: node.id, kind: node.type, turn: 0, energy: 3, block: 0,
        strength: hasRelic('crown') ? 1 : 0, plated: 0, combust: 0,
        thorns: hasRelic('thornband') ? 2 : 0,
        drawPile: shuffle(S.deck.map(c => ({ ...c }))), hand: [], discard: [], exhaust: [],
        selected: -1, log: [], over: false,
        enemies: encounterFor(node).map((id, i) => {
          const e = ENEMIES[id], hp = Math.round(ri(e.hp[0], e.hp[1]) * scale);
          return { uid: `${id}-${i}`, id, name: e.name, icon: e.icon, hp, maxHp: hp, block: 0,
                   burn: 0, vuln: hasRelic('lens') ? 1 : 0, weak: 0, strength: 0, moveIdx: ri(0, e.moves.length - 1) };
        }) };
  if (hasRelic('coalheart')) B.block += 6;
  S.battles++;
  blog(node.type === 'boss' ? 'The Burning Accountant opens the final ledger.'
    : node.type === 'elite' ? 'An elite guardian bars the stair!' : 'Enemies approach through the smoke.');
  screen = 'battle';
  beginTurn(true);
}
function blog(msg) { if (B) { B.log.push(msg); if (B.log.length > 40) B.log.shift(); } }
function drawCards(n) {
  for (let i = 0; i < n; i++) {
    if (!B.drawPile.length) { B.drawPile = shuffle(B.discard); B.discard = []; }
    if (!B.drawPile.length) return;
    if (B.hand.length < 10) B.hand.push(B.drawPile.pop()); else B.discard.push(B.drawPile.pop());
  }
}
function beginTurn(first = false) {
  B.turn++; B.energy = 3 + (first && hasRelic('kettle') ? 1 : 0);
  if (!first) B.block = 0;
  if (B.plated) B.block += B.plated;
  drawCards(5 + (first && hasRelic('quill') ? 1 : 0));
  B.selected = -1;
  blog(`— Turn ${B.turn}: your move. —`);
  render();
}
function intentOf(e) { return ENEMIES[e.id].moves[e.moveIdx % ENEMIES[e.id].moves.length]; }
function intentText(e) {
  const m = intentOf(e);
  if (m.kind === 'attack') {
    let d = m.dmg + e.strength; if (e.weak > 0) d = Math.floor(d * 0.75);
    return { label: `⚔ ${d}${m.hits ? '×' + m.hits : ''}`, cls: '' };
  }
  if (m.kind === 'guard') return { label: `🛡 ${m.block}`, cls: 'guard' };
  if (m.kind === 'buff') return { label: `↑ ${m.label}`, cls: 'buff' };
  return { label: `✦ ${m.label}`, cls: 'debuff' };
}
function damageEnemy(e, raw, source = 'card') {
  let dmg = raw;
  if (source === 'card') { dmg += B.strength; if (B.faded > 0) dmg = Math.floor(dmg * 0.75); }
  if (e.vuln > 0) dmg = Math.floor(dmg * 1.5);
  const blocked = Math.min(e.block, dmg); e.block -= blocked; dmg -= blocked;
  e.hp -= dmg;
  floaters.push({ where: e.uid, text: dmg > 0 ? `-${dmg}` : 'Blocked', color: '#ffd98a' });
  if (dmg > 0) sfx.hit();
  blog(`${e.name} takes ${dmg} damage${blocked ? ` (${blocked} blocked)` : ''}.`);
  if (e.hp <= 0 && !e.dead) { e.dead = true; S.kills++; blog(`☠ ${e.name} is settled — permanently.`); }
  return dmg;
}
function damagePlayer(raw, attacker) {
  const blocked = Math.min(B.block, raw); B.block -= blocked;
  const dmg = raw - blocked; S.hp -= dmg;
  floaters.push({ where: 'hero', text: dmg > 0 ? `-${dmg}` : 'Blocked', color: '#ff9a7a' });
  if (dmg > 0) sfx.hurt(); else sfx.block();
  blog(`You take ${dmg} damage${blocked ? ` (${blocked} blocked)` : ''}.`);
  if (attacker && B.thorns > 0 && !attacker.dead) {
    blog(`Thorns bite ${attacker.name} for ${B.thorns}.`);
    damageEnemy(attacker, B.thorns, 'thorns');
  }
  if (S.hp <= 0) {
    if (hasRelic('phoenixegg') && !S.revived) {
      S.revived = true; S.hp = Math.ceil(S.maxHp * 0.3);
      blog('🥚 The Phoenix Egg cracks — you rise from your own ashes!');
    } else { S.hp = 0; endRun(false); }
  }
}
function playCard(index, targetUid) {
  if (!B || B.over) return;
  const card = B.hand[index]; if (!card) return;
  const d = cardDef(card);
  if (d.cost > B.energy) { blog('Not enough Energy.'); render(); return; }
  const alive = B.enemies.filter(e => !e.dead);
  if (d.target === 'enemy' && !targetUid) {
    if (alive.length === 1) targetUid = alive[0].uid;
    else { B.selected = B.selected === index ? -1 : index; render(); return; }
  }
  B.energy -= d.cost; B.hand.splice(index, 1); B.selected = -1; S.cardsPlayed++;
  sfx.card();
  const target = B.enemies.find(e => e.uid === targetUid);
  const targets = d.target === 'all' ? alive : target ? [target] : [];
  let kills = 0;
  for (const e of targets) {
    const wasAlive = !e.dead;
    if (d.dmg) for (let h = 0; h < (d.hits || 1); h++) {
      let raw = d.dmg;
      if (d.execute && e.hp < e.maxHp / 2) raw *= d.execute;
      damageEnemy(e, raw);
      if (e.dead) break;
    }
    if (!e.dead) {
      if (d.burn) { e.burn += d.burn; blog(`${e.name} gains ${d.burn} Burn.`); }
      if (d.vuln) e.vuln += d.vuln;
      if (d.weak) e.weak += d.weak;
    }
    if (wasAlive && e.dead) kills++;
  }
  if (d.block) { B.block += d.block; sfx.block(); blog(`You gain ${d.block} Block.`); }
  if (d.doubleBlock) { B.block *= 2; blog(`Your Block doubles to ${B.block}.`); }
  if (d.draw) drawCards(d.draw);
  if (d.energy) B.energy += d.energy;
  if (d.heal) { heal(d.heal); blog(`You heal ${d.heal} HP.`); }
  if (d.healPerKill && kills) { heal(d.healPerKill * kills); blog(`Harvest heals ${d.healPerKill * kills} HP.`); }
  if (d.thorns) B.thorns += d.thorns;
  if (d.strength) { B.strength += d.strength; blog(`Strength rises to ${B.strength}.`); }
  if (d.plated) B.plated += d.plated;
  if (d.combust) B.combust += d.combust;
  (d.exhaust || d.type === 'power' ? B.exhaust : B.discard).push(card);
  afterAction();
}
function afterAction() {
  if (screen !== 'battle') { render(); return; }
  if (B.enemies.every(e => e.dead)) { winBattle(); return; }
  render();
}
function endTurn() {
  if (!B || B.over) return;
  if (B.combust) { blog(`Spontaneous Ledger burns everything for ${B.combust}.`);
    B.enemies.filter(e => !e.dead).forEach(e => damageEnemy(e, B.combust, 'power')); }
  B.discard.push(...B.hand); B.hand = []; B.selected = -1;
  if (B.enemies.every(e => e.dead)) { winBattle(); return; }
  // enemy phase
  for (const e of B.enemies) {
    if (e.dead || screen !== 'battle') continue;
    if (e.burn > 0) {
      blog(`🔥 ${e.name} burns for ${e.burn}.`);
      e.hp -= e.burn; floaters.push({ where: e.uid, text: `-${e.burn}🔥`, color: '#ffab5e' });
      e.burn = Math.max(0, e.burn - 1);
      if (e.hp <= 0) { e.dead = true; S.kills++; blog(`☠ ${e.name} burns away.`); continue; }
    }
    const m = intentOf(e); e.moveIdx++;
    if (m.kind === 'attack') {
      for (let h = 0; h < (m.hits || 1); h++) {
        let dmg = m.dmg + e.strength; if (e.weak > 0) dmg = Math.floor(dmg * 0.75);
        blog(`${e.name} attacks for ${dmg}.`);
        damagePlayer(dmg, e);
        if (screen !== 'battle') return;
      }
    } else if (m.kind === 'guard') { e.block += m.block; blog(`${e.name} gains ${m.block} Block.`); }
    else if (m.kind === 'buff') { e.strength += m.strength || 0; blog(`${e.name} uses ${m.label}: Strength ${e.strength}.`); }
    else { // debuff: weak/vuln on the player, modelled as lost block / frailty note
      if (m.weak) { B.energyPenalty = (B.energyPenalty || 0) + 0; B.faded = (B.faded || 0) + m.weak; }
      if (m.vuln) B.exposed = (B.exposed || 0) + m.vuln;
      blog(`${e.name} uses ${m.label} on you${m.weak ? ` (Faded ${m.weak}: your attacks are weakened)` : ''}${m.vuln ? ` (Exposed ${m.vuln})` : ''}.`);
    }
    if (e.vuln > 0) e.vuln--;
    if (e.weak > 0) e.weak--;
  }
  if (B.enemies.every(e => e.dead)) { winBattle(); return; }
  // player debuffs bite: Faded cuts strength temporarily, Exposed is flavour-checked in damagePlayer via block loss
  if (B.faded > 0) B.faded--;
  if (B.exposed > 0) { const loss = Math.min(B.block, 3 * B.exposed); B.block -= loss; if (loss) blog(`Exposed: your guard crumbles by ${loss}.`); B.exposed--; }
  beginTurn();
}
function winBattle() {
  B.over = true; sfx.win(); sfx.coin();
  const node = nodeById(B.nodeId); node.done = true; S.floor = node.floor;
  if (hasRelic('boots')) heal(4);
  if (node.type === 'boss') { endRun(true); return; }
  let gold = node.type === 'elite' ? ri(38, 55) : ri(14, 26);
  if (hasRelic('purse')) gold = Math.round(gold * 1.25);
  S.gold += gold;
  const potion = rnd() < 0.35 && S.potions.length < 3 ? pick(Object.keys(POTIONS)) : null;
  if (potion) S.potions.push(potion);
  const relic = node.type === 'elite' ? randomRelic() : null;
  rewardNow = { gold, potion, relic, choices: draftChoices(hasRelic('bell') ? 4 : 3), elite: node.type === 'elite' };
  screen = 'reward'; save(); render();
}
function usePotion(i) {
  const id = S.potions[i]; if (!id || screen !== 'battle') return;
  S.potions.splice(i, 1);
  if (id === 'fire') { const alive = B.enemies.filter(e => !e.dead); if (alive.length) damageEnemy(pick(alive), 18, 'potion'); }
  if (id === 'block') B.block += 14;
  if (id === 'energy') B.energy += 2;
  if (id === 'heal') heal(14);
  blog(`You use ${POTIONS[id].name}.`);
  afterAction();
}
function endRun(won) {
  const score = S.floor * 100 + S.kills * 15 + S.gold + (won ? 500 + S.hp * 3 : 0);
  endInfo = { won, score };
  screen = 'end'; B = null;
  if (!SHOT) try { localStorage.removeItem('emberfall-run'); } catch {}
  if (won) sfx.win();
  render();
}

// ---------- rooms ----------
function enterNode(id) {
  const node = nodeById(id);
  if (!node || !reachableIds().includes(id)) return;
  S.nodeId = id; S.floor = node.floor; blip(440);
  if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') startBattle(node);
  else if (node.type === 'rest') { screen = 'rest'; render(); }
  else if (node.type === 'shop') {
    shopStock = { cards: draftChoices(3).map(c => ({ ...c, price: ri(45, 85) })),
                  relic: Object.keys(RELICS).filter(r => !hasRelic(r))[0] || null,
                  relicPrice: 150, potion: pick(Object.keys(POTIONS)), potionPrice: 35, removePrice: 75 };
    if (shopStock.relic) shopStock.relic = pick(Object.keys(RELICS).filter(r => !hasRelic(r)));
    screen = 'shop'; render();
  }
  else if (node.type === 'event') { eventNow = pick(EVENTS); screen = 'event'; render(); }
  else if (node.type === 'treasure') { screen = 'treasure'; render(); }
  save();
}
function finishRoom(msg) {
  const node = nodeById(S.nodeId); if (node) node.done = true;
  if (msg) log0 = [msg];
  screen = 'map'; save(); render();
}
function applyEventFx(fx) {
  const notes = [];
  if (fx.hp) { if (fx.hp > 0) heal(fx.hp); else { S.hp += fx.hp; } notes.push(`${fx.hp > 0 ? '+' : ''}${fx.hp} HP`); }
  if (fx.gold) { S.gold += fx.gold; notes.push(`${fx.gold > 0 ? '+' : ''}${fx.gold} gold`); }
  if (fx.relic) { const r = randomRelic(); if (r) notes.push(`relic: ${r.name}`); }
  if (fx.upgradeRandom) { const pool = S.deck.filter(c => !c.up); if (pool.length) { const c = pick(pool); c.up = true; notes.push(`upgraded ${CARDS[c.id].name}`); } }
  if (fx.rareCard || fx.uncommonCard) {
    const rarity = fx.rareCard ? 'rare' : 'uncommon';
    const id = pick(Object.keys(CARDS).filter(k => CARDS[k].rarity === rarity));
    S.deck.push({ id, up: false }); notes.push(`card: ${CARDS[id].name}`);
  }
  if (S.hp <= 0) { S.hp = 0; endRun(false); return; }
  if (fx.elite) { const node = nodeById(S.nodeId); node.type = 'elite'; startBattle(node); return; }
  finishRoom(`Event settled${notes.length ? ': ' + notes.join(', ') : ''}. Choose your next room.`);
}

// ---------- rendering ----------
const NODE_ICON = { battle:'⚔', elite:'☠', rest:'🔥', shop:'🛒', event:'❓', treasure:'🎁', boss:'👹' };
function topbar() {
  if (!S) return '';
  return `<div class="topbar"><div class="brand">Emberfall<small>Ledger</small></div>
    <span class="stat">❤ <b>${S.hp}/${S.maxHp}</b></span>
    <span class="stat">🪙 <b>${S.gold}</b></span>
    <span class="stat">🂠 Deck <b>${S.deck.length}</b></span>
    <span class="stat">🏯 Floor <b>${Math.max(0, S.floor + 1)}/8</b></span>
    <span class="stat">🌱 Seed <b>${S.seed}</b></span><span class="spacer"></span>
    <button class="ghost" data-act="deck">View deck</button>
    <button class="ghost" data-act="help">How to play</button>
    <button class="ghost" data-act="sound">${soundOn ? '🔊' : '🔇'}</button></div>
    ${S.relics.length ? `<div class="relicRow" style="margin-top:8px">${S.relics.map(id =>
      `<span class="relic" title="${esc(RELICS[id].text)}">${RELICS[id].icon} ${esc(RELICS[id].name)}</span>`).join('')}</div>` : ''}`;
}
function heroSVG(size = 190) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 200 200" role="img" aria-label="The Ledger-Keeper, hooded, holding a burning book">
    <ellipse cx="100" cy="182" rx="58" ry="12" fill="rgba(0,0,0,.45)"/>
    <path d="M100 22 C66 34 58 74 62 118 L52 178 L148 178 L138 118 C142 74 134 34 100 22Z" fill="#274156" stroke="#0f1c28" stroke-width="4"/>
    <path d="M100 22 C78 32 72 58 76 84 L124 84 C128 58 122 32 100 22Z" fill="#16222e"/>
    <circle cx="88" cy="62" r="5" fill="#ffcf87"/><circle cx="112" cy="62" r="5" fill="#ffcf87"/>
    <path d="M62 128 L100 114 L138 128 L138 164 L100 150 L62 164Z" fill="#f6e7c8" stroke="#8a6a3b" stroke-width="4"/>
    <path d="M100 114 L100 150" stroke="#8a6a3b" stroke-width="3"/>
    <path d="M100 96 C88 78 96 62 100 48 C106 64 116 76 104 96Z" fill="#e07b2b"/>
    <path d="M100 92 C94 80 98 70 101 62 C106 72 108 82 103 92Z" fill="#ffd98a"/></svg>`;
}
function enemySVG(e, size = 150) {
  return `<div style="font-size:${size * 0.72}px;line-height:1.05;filter:drop-shadow(0 10px 14px rgba(0,0,0,.6))" role="img" aria-label="${esc(e.name)}">${e.icon}</div>`;
}
function chipsFor(e) {
  const chips = [];
  if (e.block) chips.push(`<span class="chip blockChip">🛡 ${e.block}</span>`);
  if (e.burn) chips.push(`<span class="chip">🔥 Burn ${e.burn}</span>`);
  if (e.vuln) chips.push(`<span class="chip">🖋 Exposed ${e.vuln}</span>`);
  if (e.weak) chips.push(`<span class="chip">🌫 Faded ${e.weak}</span>`);
  if (e.strength) chips.push(`<span class="chip">💪 Str ${e.strength}</span>`);
  return chips.join('');
}
function renderTitle() {
  const saved = SHOT ? null : loadSave();
  app.innerHTML = `<div class="heroRow"><div style="flex:1;min-width:340px">
    <h1 class="title">Emberfall Ledger</h1>
    <p class="subtitle">The counting-house is burning, and every debt in it is coming due.
    Climb <b>eight floors</b> of branching rooms, draft a deck from the ashes, read your
    enemies' intents, and settle the final account with <b>the Burning Accountant</b>.</p>
    <p><button class="primary" data-act="start">▶ Start a run (seed ${seed})</button>
    ${saved ? `<button class="primary" data-act="continue">Continue — floor ${Math.max(1, saved.floor + 1)}, ${saved.hp} HP</button>` : ''}</p>
    <div class="panel howto"><b>How a run works</b><ul>
      <li>🗺 Pick a glowing room on the map: battles, elites, rests, shops, events, treasure.</li>
      <li>🂠 Each turn you draw 5 cards and get <b>3 Energy</b>. Click a card, then click its target.</li>
      <li>👁 The badge above each enemy is its <b>intent</b> — block the big hits, burn the rest.</li>
      <li>🔥 <b>Burn</b> ticks down each enemy turn · 🖋 <b>Exposed</b> takes +50% · 🌫 <b>Faded</b> deals −25%.</li>
      <li>🏆 Win battles to draft cards, rest to heal or upgrade, and kill the boss on floor 8.</li>
      <li>⌨ Keys <kbd>1</kbd>–<kbd>9</kbd> play cards, <kbd>E</kbd> ends the turn, <kbd>D</kbd> views your deck.</li>
    </ul></div></div>
    <div class="heroArt panel" style="text-align:center">${heroSVG(300)}
      <div class="hint">The Ledger-Keeper, last auditor of the Emberfall counting-house.</div>
      <div style="font-size:44px;margin-top:10px">🂡 🂢 🂣 🂤</div>
      <div class="hint">28 cards · 10 foes · 10 relics · 4 events · one burning boss</div></div></div>`;
}
function renderMap() {
  const reach = reachableIds();
  const rows = S.map.slice().reverse().map(floor => `
    <div class="floorRow"><span class="floorLabel">FLOOR ${floor[0].floor + 1}</span>
    ${floor.map(n => `<button class="node ${reach.includes(n.id) ? 'reachable' : ''} ${n.done ? 'done' : ''} ${S.nodeId === n.id && n.done ? 'current' : ''}"
      data-act="node" data-id="${n.id}" ${reach.includes(n.id) ? '' : 'disabled'}
      aria-label="Floor ${n.floor + 1} ${n.type}${n.done ? ', completed' : reach.includes(n.id) ? ', available' : ''}">
      ${NODE_ICON[n.type]}<small>${n.type}</small></button>`).join('')}</div>`).join('');
  app.innerHTML = `${topbar()}<div class="panel mapWrap">
    <h2 style="margin:2px 0">🗺 The burning counting-house</h2>
    <p class="hint">${esc(log0[0] || 'Choose a glowing room. Paths only climb — there is no way back down.')}</p>${rows}
    <p class="hint">⚔ battle &nbsp; ☠ elite (relic!) &nbsp; 🔥 rest (heal / upgrade) &nbsp; 🛒 shop &nbsp; ❓ event &nbsp; 🎁 treasure &nbsp; 👹 the Burning Accountant</p></div>`;
}
function renderBattle() {
  const alive = B.enemies.filter(e => !e.dead);
  const targeting = B.selected >= 0;
  const heroChips = [
    B.block ? `<span class="chip blockChip">🛡 Block ${B.block}</span>` : '',
    B.strength ? `<span class="chip">💪 Str ${B.strength}</span>` : '',
    B.thorns ? `<span class="chip">🌹 Thorns ${B.thorns}</span>` : '',
    B.plated ? `<span class="chip">🔱 Plated ${B.plated}</span>` : '',
    B.combust ? `<span class="chip">💥 Combust ${B.combust}</span>` : '',
    B.faded ? `<span class="chip">🌫 Faded ${B.faded}</span>` : '',
    B.exposed ? `<span class="chip">🖋 Exposed ${B.exposed}</span>` : '',
  ].join('');
  app.innerHTML = `${topbar()}
  <section class="arena" aria-label="Battle arena"><div class="moon"></div><div class="towers"></div>
    <div class="fighters">
      <div class="heroBox" id="heroBox">${heroSVG(190)}
        <div class="namePlate"><b>The Ledger-Keeper</b>
          <div class="hpbar"><div class="hpfill" style="width:${100 * S.hp / S.maxHp}%"></div></div>
          ❤ ${S.hp}/${S.maxHp}<div class="chips">${heroChips}</div></div></div>
      <div class="enemies">${B.enemies.map(e => {
        const intent = intentText(e);
        return `<div class="enemyBox ${targeting && !e.dead ? 'targetable' : ''}" data-enemy="${e.uid}"
          ${targeting && !e.dead ? 'role="button" tabindex="0" aria-label="Target ' + esc(e.name) + '"' : ''}
          style="${e.dead ? 'opacity:.28;filter:grayscale(1)' : ''}">
          ${e.dead ? '<div style="font-size:44px">☠</div>' : `<span class="intent ${intent.cls}" title="Intent">${intent.label}</span>`}
          ${enemySVG(e)}
          <div class="namePlate"><b>${esc(e.name)}</b>
            <div class="hpbar"><div class="hpfill" style="width:${Math.max(0, 100 * e.hp / e.maxHp)}%"></div></div>
            ❤ ${Math.max(0, e.hp)}/${e.maxHp}<div class="chips">${chipsFor(e)}</div></div></div>`;
      }).join('')}</div>
    </div></section>
  <div class="handZone">
    <div class="energyOrb"><div class="orb">${B.energy}<small>ENERGY</small></div>
      <div class="hint" style="margin-top:6px">Turn ${B.turn}</div></div>
    <div class="hand" aria-label="Your hand">${B.hand.map((card, i) => {
      const d = cardDef(card);
      return cardHTML(card, { key: i + 1, selected: B.selected === i, unplayable: d.cost > B.energy,
        attrs: `data-act="card" data-i="${i}"` });
    }).join('') || '<p class="hint">Hand empty — end your turn.</p>'}</div>
    <div class="piles">
      <span class="stat">🂠 Draw <b>${B.drawPile.length}</b></span>
      <span class="stat">🗑 Discard <b>${B.discard.length}</b></span>
      <span class="stat">✦ Exhaust <b>${B.exhaust.length}</b></span>
      ${S.potions.map((p, i) => `<button data-act="potion" data-i="${i}" title="${esc(POTIONS[p].text)}">${POTIONS[p].icon} ${esc(POTIONS[p].name)}</button>`).join('')}
      <button class="primary" data-act="endturn">End turn ⏭</button>
    </div></div>
  <p class="hint" style="margin:6px 2px">${targeting ? '🎯 Now click an enemy to strike it (Esc cancels).' :
    'Click a card to play it. Attack cards ask for a target when several enemies stand. Keys 1–9 play, E ends the turn.'}</p>
  <div class="log" aria-live="polite">${B.log.slice(-6).map(esc).join('<br>')}</div>`;
  // floating damage numbers over the right fighter
  for (const f of floaters) {
    const host = f.where === 'hero' ? document.getElementById('heroBox')
      : document.querySelector(`[data-enemy="${f.where}"]`);
    if (host) { const el = document.createElement('div'); el.className = 'floater';
      el.textContent = f.text; el.style.color = f.color;
      el.style.left = '38%'; el.style.top = '18%'; host.style.position = 'relative'; host.appendChild(el);
      host.classList.add('shake'); }
  }
  floaters = [];
}
function renderReward() {
  const r = rewardNow;
  app.innerHTML = `${topbar()}<div class="panel" style="margin-top:16px;text-align:center">
    <h2>🏆 ${r.elite ? 'Elite settled!' : 'Victory!'} &nbsp;🪙 +${r.gold} gold
    ${r.potion ? `&nbsp; ${POTIONS[r.potion].icon} ${esc(POTIONS[r.potion].name)}` : ''}
    ${r.relic ? `&nbsp; ${r.relic.icon} ${esc(r.relic.name)}` : ''}</h2>
    ${r.relic ? `<p class="hint">${esc(r.relic.text)}</p>` : ''}
    <p>Draft one card into your deck — or keep the deck lean and skip.</p>
    <div class="choices">${r.choices.map((c, i) => cardHTML(c, { attrs: `data-act="draft" data-i="${i}"` })).join('')}</div>
    <button class="ghost" data-act="skipdraft">Skip — take nothing</button></div>`;
}
function renderRest() {
  const healAmt = Math.round(S.maxHp * 0.3);
  app.innerHTML = `${topbar()}<div class="panel" style="margin-top:16px;text-align:center">
    <div style="font-size:76px">🔥</div><h2>A quiet landing, a small fire</h2>
    <p>The smoke thins here. Rest, or hone one page of the ledger until it cuts.</p>
    <div class="choices">
      <button class="choiceCard panel" data-act="restheal"><h3>🛌 Rest</h3><p>Heal ${healAmt} HP<br>(now ${S.hp}/${S.maxHp})</p></button>
      <button class="choiceCard panel" data-act="restupgrade"><h3>⚒ Upgrade</h3><p>Upgrade one card<br>for the rest of the run</p></button>
    </div></div>`;
}
function renderShop() {
  const sh = shopStock;
  app.innerHTML = `${topbar()}<div class="panel" style="margin-top:16px;text-align:center">
    <h2>🛒 The Ink Merchant's stall</h2><p class="hint">“Everything must go — the building is, after all, on fire.” You have 🪙 ${S.gold}.</p>
    <div class="choices">${sh.cards.map((c, i) => `<div>${cardHTML(c, { attrs: `data-act="buycard" data-i="${i}" ${S.gold < c.price ? 'disabled' : ''}` })}
      <div>🪙 ${c.price}</div></div>`).join('')}</div>
    <div class="choices">
      ${sh.relic ? `<button class="choiceCard panel" data-act="buyrelic" ${S.gold < sh.relicPrice ? 'disabled' : ''}>
        <h3>${RELICS[sh.relic].icon} ${esc(RELICS[sh.relic].name)}</h3><p>${esc(RELICS[sh.relic].text)}</p><p>🪙 ${sh.relicPrice}</p></button>` : ''}
      <button class="choiceCard panel" data-act="buypotion" ${S.gold < sh.potionPrice || S.potions.length >= 3 ? 'disabled' : ''}>
        <h3>${POTIONS[sh.potion].icon} ${esc(POTIONS[sh.potion].name)}</h3><p>${esc(POTIONS[sh.potion].text)}</p><p>🪙 ${sh.potionPrice}</p></button>
      <button class="choiceCard panel" data-act="buyremove" ${S.gold < sh.removePrice ? 'disabled' : ''}>
        <h3>🗑 Card removal</h3><p>Strike one card from the ledger forever.</p><p>🪙 ${sh.removePrice}</p></button>
    </div>
    <button class="primary" data-act="leaveshop">Leave the stall ⏭</button></div>`;
}
function renderEvent() {
  const ev = eventNow;
  app.innerHTML = `${topbar()}<div class="panel" style="margin-top:16px;text-align:center">
    <div style="font-size:76px">${ev.icon}</div><h2>${esc(ev.title)}</h2>
    <p style="max-width:640px;margin:0 auto">${esc(ev.text)}</p>
    <div class="choices" style="flex-direction:column;align-items:center">
    ${ev.choices.map((c, i) => `<button class="choiceCard panel" style="width:460px;max-width:92vw"
      data-act="event" data-i="${i}" ${c.needGold && S.gold < c.needGold ? 'disabled' : ''}>${esc(c.label)}</button>`).join('')}
    </div></div>`;
}
function renderTreasure() {
  app.innerHTML = `${topbar()}<div class="panel" style="margin-top:16px;text-align:center">
    <div style="font-size:84px">🎁</div><h2>A strongbox, miraculously unburned</h2>
    <p>Inside: a relic wrapped in oilcloth, and a purse of emergency gold.</p>
    <button class="primary" data-act="opentresure">Open it</button></div>`;
}
function renderEnd() {
  const { won, score } = endInfo;
  app.innerHTML = `${topbar()}<div class="panel bigEnd" style="margin-top:16px">
    <div style="font-size:84px">${won ? '🏆' : '💀'}</div>
    <h1>${won ? 'The account is settled!' : 'The ledger burns…'}</h1>
    <p class="subtitle" style="margin:0 auto">${won
      ? 'The Burning Accountant stamps the final page PAID IN FULL and crumbles to kind ash. Dawn, improbably, breaks.'
      : 'Your pages curl, blacken, and join the smoke. Somewhere above, a stamp comes down: UNPAID.'}</p>
    <div class="choices">
      <span class="stat">Score <b>${score}</b></span><span class="stat">Floor reached <b>${S.floor + 1}/8</b></span>
      <span class="stat">Foes settled <b>${S.kills}</b></span><span class="stat">Cards played <b>${S.cardsPlayed}</b></span>
      <span class="stat">Deck <b>${S.deck.length} cards</b></span><span class="stat">Relics <b>${S.relics.length}</b></span>
    </div>
    <button class="primary" data-act="again">▶ New run (new seed)</button>
    <button class="ghost" data-act="title">Title screen</button></div>`;
}
function renderOverlay() {
  if (!overlay) return;
  const el = document.createElement('div'); el.className = 'overlay';
  if (overlay === 'help') {
    el.innerHTML = `<div class="panel"><h2>How to play Emberfall Ledger</h2>
      <div class="howto"><ul>
      <li>Climb 8 floors. Glowing rooms are reachable; paths only go up.</li>
      <li>In battle you draw 5 cards a turn with 3 Energy. Click a card; attacks then ask for a target.</li>
      <li>The badge over an enemy is its intent for this turn — plan Block around the big numbers.</li>
      <li>🔥 Burn damages at the start of the enemy's turn and ticks down. 🖋 Exposed: +50% damage taken. 🌫 Faded: −25% damage dealt. 🛡 Block absorbs damage and fades at your next turn.</li>
      <li>Draft cards after victories, upgrade at rests, spend gold in shops, and keep the deck lean.</li>
      <li>Potions are free actions in battle. The boss waits on floor 8. Good auditing.</li></ul></div>
      <button class="primary" data-act="closeoverlay">Back</button></div>`;
  } else {
    const title = overlay === 'deck' ? `Your deck (${S.deck.length} cards)`
      : overlay === 'upgrade' ? 'Choose a card to upgrade' : 'Choose a card to remove forever';
    el.innerHTML = `<div class="panel"><h2>${title}</h2>
      <div class="deckGrid">${S.deck.map((c, i) => cardHTML(c, {
        attrs: overlay === 'deck' ? 'disabled' : `data-act="overlaycard" data-i="${i}" ${overlay === 'upgrade' && c.up ? 'disabled' : ''}` })).join('')}</div>
      ${overlay === 'deck' ? '<button class="primary" data-act="closeoverlay" style="margin-top:14px">Back</button>' : ''}</div>`;
  }
  app.appendChild(el);
}
function render() {
  ({ title: renderTitle, map: renderMap, battle: renderBattle, reward: renderReward,
     rest: renderRest, shop: renderShop, event: renderEvent, treasure: renderTreasure,
     end: renderEnd }[screen] || renderTitle)();
  renderOverlay();
  document.title = `Emberfall Ledger — ${screen}`;
}

// ---------- input ----------
app.addEventListener('click', ev => {
  const enemyEl = ev.target.closest('[data-enemy]');
  if (enemyEl && B && B.selected >= 0 && screen === 'battle') {
    playCard(B.selected, enemyEl.dataset.enemy); return;
  }
  const btn = ev.target.closest('[data-act]'); if (!btn || btn.disabled) return;
  const act = btn.dataset.act, i = Number(btn.dataset.i);
  if (act === 'start') { seed = Number(params.get('seed')) || seed; newRun(); render(); }
  else if (act === 'continue') { const saved = loadSave(); if (saved) { S = saved; seed = S.seed; screen = 'map'; log0 = ['Welcome back, Keeper. The fire waited for you.']; render(); } }
  else if (act === 'again') { seed = Date.now() % 100000; newRun(); render(); }
  else if (act === 'title') { screen = 'title'; S = null; render(); }
  else if (act === 'node') enterNode(btn.dataset.id);
  else if (act === 'card') playCard(i);
  else if (act === 'endturn') endTurn();
  else if (act === 'potion') usePotion(i);
  else if (act === 'draft') { const c = rewardNow.choices[i]; S.deck.push(c); sfx.coin();
    finishRoom(`Drafted ${CARDS[c.id].name}. Your deck holds ${S.deck.length} cards. Choose the next room.`); }
  else if (act === 'skipdraft') finishRoom('You keep the deck lean. Choose the next room.');
  else if (act === 'restheal') { const amt = Math.round(S.maxHp * 0.3); heal(amt); finishRoom(`You rest by the fire and heal ${amt} HP.`); }
  else if (act === 'restupgrade') { overlay = 'upgrade'; render(); }
  else if (act === 'buycard') { const c = shopStock.cards[i]; if (S.gold >= c.price) { S.gold -= c.price; S.deck.push({ id: c.id, up: c.up }); shopStock.cards.splice(i, 1); sfx.coin(); save(); render(); } }
  else if (act === 'buyrelic') { if (S.gold >= shopStock.relicPrice) { S.gold -= shopStock.relicPrice; gainRelic(shopStock.relic); shopStock.relic = null; sfx.coin(); save(); render(); } }
  else if (act === 'buypotion') { if (S.gold >= shopStock.potionPrice && S.potions.length < 3) { S.gold -= shopStock.potionPrice; S.potions.push(shopStock.potion); shopStock.potion = pick(Object.keys(POTIONS)); sfx.coin(); save(); render(); } }
  else if (act === 'buyremove') { overlay = 'remove'; render(); }
  else if (act === 'leaveshop') finishRoom('You leave the stall smelling faintly of ink. Choose the next room.');
  else if (act === 'event') applyEventFx(eventNow.choices[i].fx);
  else if (act === 'opentresure') { const r = randomRelic(); S.gold += 45; sfx.coin();
    finishRoom(`Treasure: +45 gold${r ? ` and the relic ${r.icon} ${r.name} (${r.text})` : ''}.`); }
  else if (act === 'deck') { overlay = 'deck'; render(); }
  else if (act === 'help') { overlay = 'help'; render(); }
  else if (act === 'closeoverlay') { overlay = null; render(); }
  else if (act === 'sound') { soundOn = !soundOn; render(); }
  else if (act === 'overlaycard') {
    if (overlay === 'upgrade') { S.deck[i].up = true; const name = CARDS[S.deck[i].id].name; overlay = null;
      finishRoom(`You hone ${name} until it gleams. Choose the next room.`); }
    else if (overlay === 'remove') { const [gone] = S.deck.splice(i, 1); S.gold -= shopStock.removePrice; overlay = null; save();
      log0 = [`${CARDS[gone.id].name} is struck from the ledger.`]; render(); }
  }
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') { if (overlay) { overlay = null; render(); } else if (B) { B.selected = -1; render(); } return; }
  if (screen === 'battle' && !overlay) {
    if (/^[1-9]$/.test(ev.key)) playCard(Number(ev.key) - 1);
    else if (ev.key.toLowerCase() === 'e') endTurn();
  }
  if (ev.key.toLowerCase() === 'd' && S && screen !== 'title') { overlay = overlay === 'deck' ? null : 'deck'; render(); }
});

// ---------- drifting embers backdrop ----------
(function embers() {
  const cv = document.getElementById('embers'), ctx = cv.getContext('2d');
  let W, H; const parts = [];
  function size() { W = cv.width = innerWidth; H = cv.height = innerHeight; }
  size(); addEventListener('resize', size);
  for (let i = 0; i < 70; i++) parts.push({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.4,
    vy: 0.0004 + Math.random() * 0.0011, vx: (Math.random() - 0.5) * 0.0004, a: 0.25 + Math.random() * 0.6 });
  (function frame() {
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.y -= p.vy; p.x += p.vx + Math.sin(p.y * 22) * 0.0003;
      if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
      ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.r, 0, 7);
      ctx.fillStyle = `rgba(255,${150 + Math.floor(p.a * 70)},60,${p.a})`; ctx.fill();
    }
    requestAnimationFrame(frame);
  })();
})();

// ---------- screenshot staging + boot ----------
function stageShot(kind) {
  seed = Number(params.get('seed')) || 7;
  if (kind === 'start') { screen = 'title'; render(); return; }
  newRun();
  if (kind === 'map') {
    // pretend two floors are done so the path reads clearly
    S.map[0][1].done = true; S.map[1][0].done = true; S.nodeId = S.map[1][0].id; S.floor = 1;
    S.relics = ['coalheart', 'quill']; S.gold = 118; S.hp = 61;
    S.deck.push({ id: 'cleave', up: false }, { id: 'ignite', up: true });
    log0 = ['Two floors settled. The elite on floor 4 guards a relic — or rest first?'];
    screen = 'map'; render(); return;
  }
  if (kind === 'reward') {
    S.floor = 2; S.gold = 96; S.hp = 58; S.relics = ['purse'];
    rewardNow = { gold: 24, potion: 'block', relic: null, elite: false,
      choices: [{ id: 'pyre', up: false }, { id: 'brand', up: false }, { id: 'aegis', up: false }] };
    screen = 'reward'; render(); return;
  }
  // battle (default): a mid-run elite fight with statuses showing
  S.floor = 3; S.hp = 57; S.gold = 132; S.relics = ['coalheart', 'lens', 'thornband'];
  S.deck.push({ id: 'cleave', up: false }, { id: 'brand', up: true }, { id: 'brace', up: false });
  const node = S.map[3].find(n => n.type === 'elite') || S.map[3][0];
  S.nodeId = node.id;
  startBattle(node);
  B.enemies = [
    { uid: 'knight-0', id: 'knight', name: 'Fallen Auditor', icon: '♞', hp: 44, maxHp: 72, block: 0,
      burn: 3, vuln: 2, weak: 0, strength: 2, moveIdx: 0 },
    { uid: 'wisp-1', id: 'wisp', name: 'Ledger Wisp', icon: '👻', hp: 19, maxHp: 27, block: 6,
      burn: 0, vuln: 1, weak: 1, strength: 0, moveIdx: 1 },
  ];
  B.block = 11; B.strength = 1; B.thorns = 2; B.turn = 3; B.energy = 3;
  B.hand = [{ id: 'brand', up: true }, { id: 'guard', up: false }, { id: 'cleave', up: false },
            { id: 'study', up: false }, { id: 'spark', up: false }];
  B.drawPile = S.deck.slice(0, 6); B.discard = S.deck.slice(6, 9);
  B.log = ['An elite guardian bars the stair!', '🔥 Fallen Auditor burns for 3.',
           'You gain 11 Block.', '— Turn 3: your move. The Auditor intends ⚔ 14. —'];
  screen = 'battle'; render();
}
if (SHOT) stageShot(SHOT); else render();
