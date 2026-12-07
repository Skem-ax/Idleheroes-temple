// --- 1 EVENT PICK BENCHMARKS (Used by Smart Pick Optimizer) ---
// Cores are tracked in 100-shard units (0.5 = 50 shards); Gems in full gems (5 = 25,000 shards).
const EVENT_PICK = {
  stellars: 1250000,
  cot: 1250000,
  cores: 0.5,
  sub: 90000,
  auroraGems: 5,
  spiritveins: 200000
};

// --- NON-TRANS TENANTS & SUPPORTS ---
const NON_TRANS_TIERS = {
  'None':         { stellars: 0,        essences: 0 },
  'V1':           { stellars: 138630,   essences: 0 },
  'V2':           { stellars: 726540,   essences: 0 },
  'V3':           { stellars: 2184930,  essences: 0 },
  'V3+Spd':       { stellars: 3101620,  essences: 0 },
  'V4':           { stellars: 4935000,  essences: 0 },
  'T1':           { stellars: 5242350,  essences: 31020 },
  'T2':           { stellars: 5879700,  essences: 100840 },
  'T3':           { stellars: 7007050,  essences: 233460 },
  'T4':           { stellars: 8784400,  essences: 452880 },
  'T5':           { stellars: 11371750, essences: 783100 },
  'Max (Lv.120)': { stellars: 14929100, essences: 1248120 }
};

// --- TEMPLE LEVELS MATRIX ---
// Format: [level, label, dp, d[1..6], heroes, cores, sublis, essences, stellars, cot, spiritveins, auroraGems]
const TEMPLE_LEVELS = [
  [1,  "1",   0,  [1,0,0,0,0,0],    1,  4,   720000,   1248120,  14929100,   5420000,   0,         5],
  [2,  "2",   0,  [3,0,0,0,0,0],    3,  12,  2160000,  3744360,  47251920,   16260000,  591708,    15],
  [3,  "3",   1,  [2,2,0,0,0,0],    4,  16,  2880000,  4992480,  65312560,   22860000,  1343344,   34],
  [4,  "4",   2,  [0,1,2,0,0,0],    3,  12,  2160000,  3744360,  53686920,   19530000,  2136108,   54],
  [5,  "5",   3,  [2,1,1,1,0,0],    5,  20,  3600000,  6240600,  87003200,   31290000,  2966180,   75],
  [6,  "6",   4,  [0,2,2,1,0,0],    5,  20,  3600000,  6240600,  90798200,   33220000,  3876980,   98],
  [7,  "7",   4,  [1,1,2,2,0,0],    6,  24,  4320000,  7488720,  109848840,  40310000,  4866216,   123],
  [8,  "8",   5,  [0,0,2,2,1,0],    5,  20,  3600000,  6240600,  99543200,   37660000,  5975780,   151],
  [9,  "9",   5,  [0,0,2,3,1,0],    6,  24,  4320000,  7488720,  119748840,  45340000,  7242216,   183],
  [10, "10",  6,  [0,0,3,2,2,0],    7,  28,  5040000,  8736840,  140284480,  53200000,  8587852,   217],
  [11, "11",  6,  [0,0,2,2,2,1],    7,  28,  5040000,  8736840,  146823430,  56470000,  10157552,  256],
  [12, "12",  7,  [0,0,1,3,3,1],    8,  32,  5760000,  9984960,  170989070,  66170000,  12374388,  312],
  [13, "13",  7,  [0,0,1,3,3,2],    9,  36,  6480000,  11233080, 195918660,  76200000,  14774924,  372],
  [14, "14",  8,  [0,0,0,4,3,3],    10, 40,  7200000,  12481200, 222663250,  87150000,  17611060,  443],
  [15, "15",  8,  [0,0,0,5,4,3],    12, 48,  8640000,  14977440, 265219530,  103610000, 20658732,  520],
  [16, "16",  9,  [0,0,0,6,4,4],    14, 56,  10080000, 17473680, 310354760,  121320000, 24325704,  612],
  [17, "17",  9,  [0,0,0,8,6,4],    18, 72,  12960000, 22466160, 395467320,  154240000, 30421048,  766],
  [18, "18",  9,  [0,0,0,10,6,5],   21, 84,  15120000, 26210520, 460808190,  179630000, 35354456,  890],
  [19, "19",  10, [0,0,0,12,8,5],   25, 100, 18000000, 31203000, 545920750,  212550000, 41449800,  1044],
  [20, "20",  10, [0,0,0,12,8,6],   26, 104, 18720000, 32451120, 570850340,  222580000, 43850336,  1104],
  [21, "21",  10, [0,0,0,14,10,6],  30, 120, 21600000, 37443600, 655962900,  255500000, 49945680,  1258],
  [22, "22",  10, [0,0,0,16,12,8],  36, 144, 25920000, 44932320, 790934640,  308480000, 60842096,  1532],
  [23, "23",  11, [0,0,0,16,14,8],  38, 152, 27360000, 47428560, 835635920,  326040000, 64404568,  1622],
  [24, "24*", 11, [0,0,0,16,16,10], 42, 168, 30240000, 52421040, 930196380,  363660000, 72768112,  1832],
  [25, "25*", 12, [0,0,0,18,16,12], 46, 184, 33120000, 57413520, 1020466840, 399080000, 80102056,  2016],
  [26, "26*", 12, [0,0,0,18,18,12], 48, 192, 34560000, 59909760, 1065168120, 416640000, 83664528,  2106],
  [27, "27*", 13, [0,0,0,20,18,14], 52, 208, 37440000, 64902240, 1155438580, 452060000, 90998472,  2290],
  [28, "28*", 13, [0,0,0,20,20,14], 54, 216, 38880000, 67398480, 1200139860, 469620000, 94560944,  2380],
  [29, "29*", 14, [0,0,0,22,20,16], 58, 232, 41760000, 72390960, 1290410320, 505040000, 101894888, 2564],
  [30, "30*", 15, [0,0,0,22,22,16], 60, 240, 43200000, 74887200, 1335111600, 522600000, 105457360, 2654]
].map(([level, label, dp, d, heroes, cores, sublis, essences, stellars, cot, spiritveins, auroraGems]) =>
  ({ level, label, dp, d, heroes, cores, sublis, essences, stellars, cot, spiritveins, auroraGems })
);

// --- DESTINY HERO DEFINITIONS (D0 to D6) ---
const HERO_DEFS = [
  { id: 'd1_1', label: 'D0', iconIndex: 1, color: 'teal',    costs: { stellars: 14929100, spiritveins: 0,       auroraGems: 5,  cotOff: 0 } },
  { id: 'd1',   label: 'D1', iconIndex: 1, color: 'emerald', costs: { stellars: 15750640, spiritveins: 197236,  auroraGems: 5,  cotOff: 0 } },
  { id: 'd2',   label: 'D2', iconIndex: 2, color: 'sky',     costs: { stellars: 16893670, spiritveins: 474436,  auroraGems: 12, cotOff: 590000 } },
  { id: 'd3',   label: 'D3', iconIndex: 3, color: 'violet',  costs: { stellars: 18390640, spiritveins: 830836,  auroraGems: 21, cotOff: 1340000 } },
  { id: 'd4',   label: 'D4', iconIndex: 4, color: 'amber',   costs: { stellars: 20205640, spiritveins: 1266436, auroraGems: 32, cotOff: 2260000 } },
  { id: 'd5',   label: 'D5', iconIndex: 5, color: 'rose',    costs: { stellars: 22350640, spiritveins: 1781236, auroraGems: 45, cotOff: 3360000 } },
  { id: 'd6',   label: 'D6', iconIndex: 6, color: 'fuchsia', costs: { stellars: 24929590, spiritveins: 2400536, auroraGems: 60, cotOff: 4610000 } }
];

// --- INFUSION SUBLIMATION NODE LEVELS (25,800 per node) ---
const INFUSION_SUB_LEVELS = {
  subActive: [42, 43, 44, 45, 47, 48, 49],
  subP1:     [50, 52, 53, 54, 55, 57, 58],
  subP2:     [59, 60, 62, 63, 64, 65, 67],
  subP3:     [68, 69, 70, 72, 73, 74, 75]
};

// --- PURE SUBLIMATION CHESTS ---
const PURE_SUB_CHESTS = [
  { id: 'sub90k',  label: '90k Chests',   amt: 90000 },
  { id: 'sub45k',  label: '45k Chests',   amt: 45000 },
  { id: 'sub9k',   label: '9k Chests',    amt: 9000 },
  { id: 'sub1800', label: '1,800 Chests', amt: 1800 },
  { id: 'sub1',    label: '1-pt Chests',  amt: 1 }
];

// --- MIXED CHESTS (Ordered narrow -> broad so flexible chests fill remaining gaps) ---
const MIXED_CHESTS = [
  {
    id: 'relaySubCore', title: 'Relay Sub / Core Chest', desc: '9k Sub or 5 Core Shards',
    opts: ['SUB_9000', { key: 'Cores', deficitKey: 'cores', amount: 0.05, c: 'rose' }]
  },
  {
    id: 'relayDestiny', title: 'Relay Destiny Pick Chest', desc: '30k Veins or 3,750 Gem Shards',
    opts: [
      { key: 'Spiritveins', deficitKey: 'spiritveins', amount: 30000, c: 'orange' },
      { key: 'AuroraGems', deficitKey: 'auroraGems', amount: 0.75, c: 'cyan' }
    ]
  },
  {
    id: 'monthlyF2p', title: 'Monthly F2P Chest', desc: '2.5k Stellar/CoT or 180 Sub',
    opts: [
      { key: 'Stellars', deficitKey: 'stellars', amount: 2500, c: 'sky' },
      { key: 'CoT', deficitKey: 'cot', amount: 2500, c: 'purple' },
      'SUB_180'
    ]
  },
  {
    id: 'starExp', title: 'Star Expedition Chest', desc: '25k S/CoT, 1.8k Sub, 1 Core, 5k Vein, 625 Gem',
    opts: [
      { key: 'Stellars', deficitKey: 'stellars', amount: 25000, c: 'sky' },
      { key: 'CoT', deficitKey: 'cot', amount: 25000, c: 'purple' },
      'SUB_1800',
      { key: 'Cores', deficitKey: 'cores', amount: 0.01, c: 'rose' },
      { key: 'Spiritveins', deficitKey: 'spiritveins', amount: 5000, c: 'orange' },
      { key: 'AuroraGems', deficitKey: 'auroraGems', amount: 0.125, c: 'cyan' }
    ]
  },
  {
    id: 'imps', title: "Imp's Chest", desc: '62k S/CoT, 4.5k Sub, 3 Cores, 12k Vein, 1.5k Gem',
    opts: [
      { key: 'Stellars', deficitKey: 'stellars', amount: 62000, c: 'sky' },
      { key: 'CoT', deficitKey: 'cot', amount: 62000, c: 'purple' },
      'SUB_4500',
      { key: 'Cores', deficitKey: 'cores', amount: 0.03, c: 'rose' },
      { key: 'Spiritveins', deficitKey: 'spiritveins', amount: 12000, c: 'orange' },
      { key: 'AuroraGems', deficitKey: 'auroraGems', amount: 0.3, c: 'cyan' }
    ]
  }
];

// --- BAG MODAL INPUT DEFINITIONS ---
const BAG_FIELDS = {
  cores: [
    { id: 'bag_fullCores',    label: 'Full Cores (400 Shards)', ph: '0' },
    { id: 'bag_coreChests50', label: '50-Shard Chests',         ph: '0' },
    { id: 'bag_coreShards',   label: 'Universal Shards',        ph: '0' }
  ],
  subs: [
    { id: 'bag_subActive', label: 'Active',    col: 'blue',   ph: 'e.g. 180k' },
    { id: 'bag_subP1',     label: 'Passive 1', col: 'amber',  ph: 'e.g. 180k' },
    { id: 'bag_subP2',     label: 'Passive 2', col: 'violet', ph: 'e.g. 180k' },
    { id: 'bag_subP3',     label: 'Passive 3', col: 'rose',   ph: 'e.g. 180k' }
  ],
  currencies: [
    { id: 'bag_essences',     label: 'Essences',              col: 'amber',  ph: 'e.g. 5M' },
    { id: 'bag_stellars',     label: 'Stellars',              col: 'sky',    ph: 'e.g. 50M' },
    { id: 'bag_cot',          label: 'CoT',                   col: 'purple', ph: 'e.g. 20M' },
    { id: 'bag_spiritveins',  label: 'Spiritveins',           col: 'orange', ph: 'e.g. 1.5M' },
    { id: 'bag_auroraGems',   label: 'Aurora Gems',           col: 'cyan',   ph: 'e.g. 45' },
    { id: 'bag_auroraShards', label: 'Gem Shards (5000=1)',   col: 'cyan',   ph: 'e.g. 3750' }
  ]
};

// --- PERSISTENT INPUT IDS ---
const INPUT_IDS = [
  'currentLevel', 'targetLevel',
  ...HERO_DEFS.map(h => 'hero_' + h.id), 'hero_extraTrans',
  ...BAG_FIELDS.cores.map(f => f.id),
  ...BAG_FIELDS.subs.map(f => f.id),
  ...BAG_FIELDS.currencies.map(f => f.id),
  ...PURE_SUB_CHESTS.map(c => 'chest_' + c.id),
  'chest_transSphere', 'chest_trans1',
  ...MIXED_CHESTS.map(c => 'chest_' + c.id)
];