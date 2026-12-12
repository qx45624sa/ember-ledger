// Emberfall Ledger — original card, enemy, relic and event data.
// A card definition: cost, type, target ('enemy' | 'self' | 'all'), and an
// effect list the engine in main.js interprets. `up` overrides fields when
// the card is upgraded at a rest site. Text uses {d} {b} {n} placeholders
// filled from the (possibly upgraded) numbers, so text never lies.

export const CARDS = {
  strike:   { name:'Ember Strike', cost:1, type:'attack', target:'enemy', icon:'⚔', rarity:'starter',
              dmg:6, text:'Deal {d} damage.', up:{ dmg:9 } },
  guard:    { name:'Ledger Guard', cost:1, type:'skill', target:'self', icon:'🛡', rarity:'starter',
              block:5, text:'Gain {b} Block.', up:{ block:8 } },
  spark:    { name:'Kindled Spark', cost:0, type:'attack', target:'enemy', icon:'✦', rarity:'starter',
              dmg:3, burn:1, text:'Deal {d} damage. Apply {n} Burn.', up:{ dmg:5, burn:2 } },
  cleave:   { name:'Ashen Cleave', cost:1, type:'attack', target:'all', icon:'🪓', rarity:'common',
              dmg:5, text:'Deal {d} damage to ALL enemies.', up:{ dmg:8 } },
  twin:     { name:'Twin Entries', cost:1, type:'attack', target:'enemy', icon:'✒', rarity:'common',
              dmg:4, hits:2, text:'Deal {d} damage twice.', up:{ dmg:6 } },
  heavy:    { name:'Closing Balance', cost:2, type:'attack', target:'enemy', icon:'⚖', rarity:'common',
              dmg:14, text:'Deal {d} damage.', up:{ dmg:19 } },
  brace:    { name:'Iron Binding', cost:1, type:'skill', target:'self', icon:'📕', rarity:'common',
              block:8, text:'Gain {b} Block.', up:{ block:12 } },
  study:    { name:'Margin Notes', cost:1, type:'skill', target:'self', icon:'🔎', rarity:'common',
              draw:2, text:'Draw {n} cards.', up:{ draw:3 } },
  ignite:   { name:'Ignite the Page', cost:1, type:'skill', target:'enemy', icon:'🔥', rarity:'common',
              burn:3, text:'Apply {n} Burn.', up:{ burn:5 } },
  expose:   { name:'Red Ink', cost:1, type:'skill', target:'enemy', icon:'🖋', rarity:'common',
              vuln:2, text:'Apply {n} Exposed (takes 50% more damage).', up:{ vuln:3, cost:0 } },
  siphon:   { name:'Wax Siphon', cost:1, type:'attack', target:'enemy', icon:'🕯', rarity:'common',
              dmg:5, heal:3, text:'Deal {d} damage. Heal {n} HP.', up:{ dmg:8, heal:5 } },
  flurry:   { name:'Paper Flurry', cost:0, type:'attack', target:'enemy', icon:'🗞', rarity:'common',
              dmg:2, hits:3, text:'Deal {d} damage 3 times.', up:{ dmg:3 } },
  wall:     { name:'Vault Door', cost:2, type:'skill', target:'self', icon:'🚪', rarity:'uncommon',
              block:14, text:'Gain {b} Block.', up:{ block:20 } },
  rally:    { name:'Second Wind', cost:1, type:'skill', target:'self', icon:'🌬', rarity:'uncommon',
              energy:1, draw:1, text:'Gain {n} Energy. Draw 1 card.', up:{ draw:2 } },
  weaken:   { name:'Faded Script', cost:1, type:'skill', target:'all', icon:'🌫', rarity:'uncommon',
              weak:2, text:'Apply {n} Faded to ALL enemies (they deal 25% less).', up:{ weak:3, cost:0 } },
  brand:    { name:'Brand of Cinders', cost:2, type:'attack', target:'enemy', icon:'♨', rarity:'uncommon',
              dmg:8, burn:3, text:'Deal {d} damage. Apply {n} Burn.', up:{ dmg:11, burn:4 } },
  riposte:  { name:'Counterfoil', cost:1, type:'skill', target:'self', icon:'↩', rarity:'uncommon',
              block:6, thorns:3, text:'Gain {b} Block and {n} Thorns this combat.', up:{ block:9, thorns:5 } },
  surge:    { name:'Overdraft', cost:0, type:'skill', target:'self', icon:'💸', rarity:'uncommon',
              energy:2, exhaust:true, text:'Gain {n} Energy. Exhaust.', up:{ energy:3 } },
  insight:  { name:'Deep Audit', cost:2, type:'skill', target:'self', icon:'🧮', rarity:'uncommon',
              draw:3, block:4, text:'Draw {n} cards. Gain {b} Block.', up:{ draw:4, block:7 } },
  venom:    { name:'Inkwell Venom', cost:1, type:'attack', target:'enemy', icon:'🧪', rarity:'uncommon',
              dmg:4, weak:1, vuln:1, text:'Deal {d} damage. Apply 1 Faded and 1 Exposed.', up:{ dmg:7, weak:2, vuln:2 } },
  pyre:     { name:'Funeral Pyre', cost:2, type:'attack', target:'all', icon:'🏮', rarity:'rare',
              dmg:9, burn:2, text:'Deal {d} damage to ALL enemies. Apply {n} Burn to each.', up:{ dmg:13, burn:3 } },
  execute:  { name:'Final Settlement', cost:2, type:'attack', target:'enemy', icon:'☠', rarity:'rare',
              dmg:10, execute:2, text:'Deal {d} damage. Double it if the enemy is below half HP.', up:{ dmg:15 } },
  phoenix:  { name:'Phoenix Clause', cost:1, type:'power', target:'self', icon:'🦅', rarity:'rare',
              strength:2, text:'Gain {n} Strength (attacks deal that much more).', up:{ strength:3 } },
  aegis:    { name:'Aegis of Ash', cost:2, type:'power', target:'self', icon:'🔱', rarity:'rare',
              plated:3, text:'At the start of your turn, gain {n} Block.', up:{ plated:5, cost:1 } },
  combust:  { name:'Spontaneous Ledger', cost:1, type:'power', target:'self', icon:'💥', rarity:'rare',
              combust:4, text:'At the end of your turn, deal {n} damage to ALL enemies.', up:{ combust:7 } },
  gamble:   { name:'Loaded Dice', cost:0, type:'skill', target:'self', icon:'🎲', rarity:'rare',
              draw:2, exhaust:true, text:'Draw {n} cards. Exhaust.', up:{ draw:3 } },
  harvest:  { name:'Soul Harvest', cost:1, type:'attack', target:'all', icon:'🌾', rarity:'rare',
              dmg:6, healPerKill:4, text:'Deal {d} damage to ALL enemies. Heal {n} HP per enemy slain.', up:{ dmg:9, healPerKill:6 } },
  mirror:   { name:'Mirror Entry', cost:1, type:'skill', target:'self', icon:'🪞', rarity:'uncommon',
              doubleBlock:true, text:'Double your Block.', up:{ cost:0 } },
};

export const STARTER_DECK = ['strike','strike','strike','strike','guard','guard','guard','guard','spark','study'];

export const RELICS = {
  coalheart: { icon:'🖤', name:'Coal Heart', text:'Start each combat with 6 Block.' },
  quill:     { icon:'🪶', name:'Gilded Quill', text:'Draw 1 extra card on your first turn of each combat.' },
  purse:     { icon:'👛', name:'Ember Purse', text:'Gain 25% more gold from battles.' },
  boots:     { icon:'🥾', name:'Ashwalker Boots', text:'Heal 4 HP after each battle.' },
  lens:      { icon:'🔭', name:'Auditor’s Lens', text:'Enemies start combat with 1 Exposed.' },
  kettle:    { icon:'🫖', name:'Everfull Kettle', text:'Start each combat with 1 extra Energy.' },
  thornband: { icon:'🌹', name:'Thorn Band', text:'Gain 2 Thorns in every combat.' },
  bell:      { icon:'🔔', name:'Ledger Bell', text:'Card rewards offer 4 choices instead of 3.' },
  phoenixegg:{ icon:'🥚', name:'Phoenix Egg', text:'The first time you would die, revive at 30% HP instead.' },
  crown:     { icon:'👑', name:'Cinder Crown', text:'Gain 1 Strength in every combat.' },
};

// Enemy intents cycle through `moves`. kind: attack | guard | buff | debuff | multi
export const ENEMIES = {
  moth:    { name:'Cinder Moth', icon:'🦋', hp:[26,32], moves:[
             {kind:'attack', dmg:6}, {kind:'debuff', weak:1, label:'Dust'}, {kind:'attack', dmg:8}] },
  imp:     { name:'Ink Imp', icon:'👺', hp:[30,38], moves:[
             {kind:'attack', dmg:7}, {kind:'attack', dmg:5, hits:2}, {kind:'guard', block:8}] },
  hound:   { name:'Ash Hound', icon:'🐺', hp:[38,46], moves:[
             {kind:'attack', dmg:9}, {kind:'buff', strength:2, label:'Howl'}, {kind:'attack', dmg:11}] },
  wisp:    { name:'Ledger Wisp', icon:'👻', hp:[24,30], moves:[
             {kind:'debuff', vuln:1, label:'Mark'}, {kind:'attack', dmg:8}, {kind:'attack', dmg:6, hits:2}] },
  golem:   { name:'Vault Golem', icon:'🗿', hp:[58,70], moves:[
             {kind:'guard', block:12}, {kind:'attack', dmg:13}, {kind:'attack', dmg:16}] },
  cultist: { name:'Pyre Acolyte', icon:'🧙', hp:[40,48], moves:[
             {kind:'buff', strength:3, label:'Chant'}, {kind:'attack', dmg:9}, {kind:'attack', dmg:12}] },
  spider:  { name:'Glass Spider', icon:'🕷', hp:[34,42], moves:[
             {kind:'attack', dmg:6, hits:2}, {kind:'debuff', weak:2, label:'Web'}, {kind:'attack', dmg:10}] },
  knight:  { name:'Fallen Auditor', icon:'♞', hp:[66,78], moves:[
             {kind:'attack', dmg:12}, {kind:'guard', block:14}, {kind:'attack', dmg:8, hits:2}, {kind:'buff', strength:2, label:'Oath'}] },
  dragon:  { name:'Ember Wyrmling', icon:'🐲', hp:[74,86], moves:[
             {kind:'attack', dmg:11}, {kind:'attack', dmg:7, hits:2}, {kind:'buff', strength:2, label:'Kindle'}, {kind:'attack', dmg:17}] },
  boss:    { name:'The Burning Accountant', icon:'👹', hp:[150,150], moves:[
             {kind:'attack', dmg:14}, {kind:'debuff', weak:1, vuln:1, label:'Audit'},
             {kind:'attack', dmg:9, hits:2}, {kind:'guard', block:18},
             {kind:'buff', strength:3, label:'Compound'}, {kind:'attack', dmg:22}] },
};

export const EVENTS = [
  { title:'A Shrine of Cold Ash', icon:'⛩', text:'A shrine keeper offers to burn one page of your ledger — for a price in blood or gold.',
    choices:[
      { label:'Offer blood (−8 HP): upgrade a random card', fx:{ hp:-8, upgradeRandom:true } },
      { label:'Offer 40 gold: gain a random relic', fx:{ gold:-40, relic:true }, needGold:40 },
      { label:'Walk away', fx:{} } ] },
  { title:'The Ink Merchant', icon:'🧳', text:'“Fine inks, finer clauses,” she says, opening a case that smells of smoke.',
    choices:[
      { label:'Buy a rare card (60 gold)', fx:{ gold:-60, rareCard:true }, needGold:60 },
      { label:'Trade 10 HP for 70 gold', fx:{ hp:-10, gold:70 } },
      { label:'Decline politely', fx:{} } ] },
  { title:'A Burning Library', icon:'📚', text:'Shelves collapse in slow motion. One book still glows with readable light.',
    choices:[
      { label:'Grab the book (−6 HP): add a random uncommon card', fx:{ hp:-6, uncommonCard:true } },
      { label:'Warm your hands: heal 12 HP', fx:{ hp:12 } },
      { label:'Leave it to the fire', fx:{} } ] },
  { title:'The Toll Bridge', icon:'🌉', text:'A toll-keeper made of stacked coins blocks the bridge over the ember river.',
    choices:[
      { label:'Pay the toll (35 gold)', fx:{ gold:-35 }, needGold:35 },
      { label:'Fight the toll-keeper (elite battle)', fx:{ elite:true } },
      { label:'Swim (−10 HP)', fx:{ hp:-10 } } ] },
];

export const POTIONS = {
  fire:   { icon:'🧪', name:'Fire Flask', text:'Deal 18 damage to a random enemy.' },
  block:  { icon:'🫙', name:'Stone Salve', text:'Gain 14 Block.' },
  energy: { icon:'⚡', name:'Spark Tonic', text:'Gain 2 Energy.' },
  heal:   { icon:'🍵', name:'Ember Tea', text:'Heal 14 HP.' },
};
