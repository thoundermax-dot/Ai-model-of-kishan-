import type { CropProfile, SampleCropSpecimen } from '../lib/agriTypes.ts';

export const SAMPLE_CROP_SPECIMENS: SampleCropSpecimen[] = [
  {
    id: 'specimen-tomato-blight',
    label: 'Tomato Leaf — Concentric Spots',
    crop: 'Tomato',
    stage: 'Flowering / Fruiting',
    hint: 'Dark brown target rings with yellow halo on lower leaves',
    imageUrl: '/src/assets/images/crop_tomato_blight_1796306608390.jpg',
  },
  {
    id: 'specimen-maize-nitrogen',
    label: 'Maize Leaf — Midrib Yellowing',
    crop: 'Maize / Corn',
    stage: 'Vegetative',
    hint: 'V-shaped chlorosis running down the center vein from tip',
    imageUrl: '/src/assets/images/crop_maize_nitrogen_1796306608427.jpg',
  },
  {
    id: 'specimen-wheat-harvest',
    label: 'Wheat Ears — Golden Maturity',
    crop: 'Wheat',
    stage: 'Pre-Harvest / Maturity',
    hint: 'Amber grain heads ready to check moisture and harvest timing',
    imageUrl: '/src/assets/images/crop_wheat_harvest_1796306617585.jpg',
  },
  {
    id: 'specimen-rice-blast',
    label: 'Paddy Leaf — Diamond Lesions',
    crop: 'Rice / Paddy',
    stage: 'Vegetative',
    hint: 'Spindle-shaped gray-centered lesions with brown edges in dew',
    imageUrl: '/src/assets/images/crop_rice_blast_1796306610110.jpg',
  },
];

export const QUICK_FARMING_PROMPTS: Array<{ label: string; question: string }> = [
  {
    label: 'Wheat Harvest Timing',
    question:
      'What exact grain moisture percentage and field signs tell me wheat is ready to harvest without shattering loss?',
  },
  {
    label: 'Paddy NPK Quantity',
    question:
      'How many kg of Urea, DAP, and MOP should I apply per acre for 30-day-old transplanted paddy rice, and how should I split the doses?',
  },
  {
    label: 'Rainy Blight Prevention',
    question:
      'After three days of rain, how do I prevent early blight and fungal leaf spot from spreading in my tomato crop?',
  },
  {
    label: 'Post-Harvest Grain Drying',
    question:
      'What is the safest sun-drying and storage method for harvested maize and rice to prevent mold and weevil damage?',
  },
];

export const CROP_PROFILES: CropProfile[] = [
  {
    id: 'wheat',
    name: 'Wheat',
    season: 'Rabi / Winter',
    daysToHarvest: '115–135 days',
    targetMoisturePct: '14%–16% at harvest',
    baseNkgPerAcre: 48,
    basePkgPerAcre: 24,
    baseKkgPerAcre: 16,
    fymTonsPerAcre: 4,
    foliarSprayNote: '2% Urea (20 g/L water) or 00:52:34 at boot-leaf stage if leaves pale.',
    splitSchedule: [
      { stage: 'Basal (At Sowing)', nPct: 50, pPct: 100, kPct: 100, timing: 'Day 0 — Drill below seed' },
      { stage: 'Crown Root Initiation (CRI)', nPct: 25, pPct: 0, kPct: 0, timing: 'Day 21–25 — After first irrigation' },
      { stage: 'Late Tillering / Jointing', nPct: 25, pPct: 0, kPct: 0, timing: 'Day 45–50 — Before ear emergence' },
    ],
    harvestIndicators: [
      '85%+ of spikes and upper stalks have turned crisp golden-yellow.',
      'Kernels feel hard and cannot be dented easily with a thumbnail (hard dough to dead ripe).',
      'Grain moisture drops to 14%–16% for combine harvesting or 18%–20% for manual sickle cutting.',
    ],
    cuttingAndHandling: [
      'Harvest during cool morning hours (7:00–11:00 AM) to minimize spike shattering.',
      'Set combine reel speed slightly above ground speed and concave clearance to avoid cracked grain.',
      'Dry threshed grain in thin 5 cm layers to 12% moisture before bagging in clean airtight sacks.',
    ],
    storageMoistureTarget: '11.5%–12.0%',
  },
  {
    id: 'rice',
    name: 'Rice / Paddy',
    season: 'Kharif / Monsoon',
    daysToHarvest: '110–140 days',
    targetMoisturePct: '20%–22% at harvest',
    baseNkgPerAcre: 45,
    basePkgPerAcre: 22,
    baseKkgPerAcre: 22,
    fymTonsPerAcre: 5,
    foliarSprayNote: '0.5% Zinc Sulfate (5 g/L) + 0.25% slaked lime if khaira bronzing appears.',
    splitSchedule: [
      { stage: 'Basal (Puddling)', nPct: 33, pPct: 100, kPct: 50, timing: 'Day 0 — Before transplanting' },
      { stage: 'Active Tillering', nPct: 34, pPct: 0, kPct: 0, timing: 'Day 21–28 — Drain water briefly, top-dress' },
      { stage: 'Panicle Initiation', nPct: 33, pPct: 0, kPct: 50, timing: 'Day 45–55 — Boosts grain filling' },
    ],
    harvestIndicators: [
      '80%–85% of panicles turn straw-colored; lower 15% of grains at panicle base are hard dough.',
      'Drain standing field water completely 10–14 days before planned harvest for uniform ripening.',
      'Rough rice grain moisture reads 20%–22% (harvesting below 17% causes heavy milling breakage).',
    ],
    cuttingAndHandling: [
      'Thresh within 24 hours of cutting to prevent stack heating and yellow grain discoloration.',
      'Sun-dry paddy in shade-rotated 4 cm strips, turning every 45 minutes to prevent fissure cracks.',
      'Store in dry elevated pallets once moisture stabilizes at 13%–14%.',
    ],
    storageMoistureTarget: '13.0%–14.0%',
  },
  {
    id: 'tomato',
    name: 'Tomato',
    season: 'Rabi & Summer',
    daysToHarvest: '65–85 days (multi-pick)',
    targetMoisturePct: 'Fresh fruit maturity stages',
    baseNkgPerAcre: 50,
    basePkgPerAcre: 32,
    baseKkgPerAcre: 40,
    fymTonsPerAcre: 8,
    foliarSprayNote: 'Calcium Nitrate 3 g/L + Boron 1 g/L during fruit set to stop blossom-end rot.',
    splitSchedule: [
      { stage: 'Basal (Bed Preparation)', nPct: 30, pPct: 100, kPct: 40, timing: 'Day 0 — Incorporate into raised beds' },
      { stage: 'Vegetative / Pre-Flowering', nPct: 35, pPct: 0, kPct: 30, timing: 'Day 25–30 — Side-dress 10 cm from stem' },
      { stage: 'Fruit Setting & Bulking', nPct: 35, pPct: 0, kPct: 30, timing: 'Day 45–55 — Support heavy trusses' },
    ],
    harvestIndicators: [
      'Pick at Breaker/Turning stage (10%–30% pink at blossom end) for distant transport markets.',
      'Pick at Pink-Red stage for local retail and full-red firm stage for processing.',
      'Avoid picking wet foliage or fruit right after rain or overhead irrigation to limit rot.',
    ],
    cuttingAndHandling: [
      'Twist gently with calyx attached during early morning when fruit temperature is lowest.',
      'Use shallow ventilated plastic crates (max 15 kg) rather than deep sacks to avoid crushing.',
      'Keep harvested crates in shaded cooling area (12°C–15°C) away from direct sunlight.',
    ],
    storageMoistureTarget: 'Fresh produce — 85%–90% RH',
  },
  {
    id: 'maize',
    name: 'Maize / Corn',
    season: 'Kharif & Rabi',
    daysToHarvest: '95–115 days',
    targetMoisturePct: '20%–24% for cob harvest',
    baseNkgPerAcre: 52,
    basePkgPerAcre: 24,
    baseKkgPerAcre: 20,
    fymTonsPerAcre: 5,
    foliarSprayNote: '19:19:19 NPK (5 g/L) at knee-high stage if V-shaped nitrogen yellowing appears.',
    splitSchedule: [
      { stage: 'Basal (Sowing)', nPct: 30, pPct: 100, kPct: 100, timing: 'Day 0 — Band place 5 cm beside seed' },
      { stage: 'Knee-High (V6–V8)', nPct: 40, pPct: 0, kPct: 0, timing: 'Day 25–30 — Side-dress and earth up' },
      { stage: 'Tasseling / Pre-Silking', nPct: 30, pPct: 0, kPct: 0, timing: 'Day 48–55 — Critical for cob size' },
    ],
    harvestIndicators: [
      'Husk leaves dry to pale tan while stalk may still retain slight greenness.',
      'Black layer (abscission spot) forms at the base of kernels when scraped from the cob.',
      'Silks are completely dry and brown; grain moisture drops to 20%–24%.',
    ],
    cuttingAndHandling: [
      'De-husk cobs cleanly and discard moldy or earworm-damaged tips before shelling.',
      'Shell once kernel moisture reaches 15%–16% to avoid crushing the germ.',
      'Dry shelled grain to 12.5% moisture to prevent aflatoxin development in storage.',
    ],
    storageMoistureTarget: '12.0%–13.0%',
  },
  {
    id: 'cotton',
    name: 'Cotton',
    season: 'Kharif',
    daysToHarvest: '140–175 days (3–4 pickings)',
    targetMoisturePct: '8%–10% seed cotton',
    baseNkgPerAcre: 44,
    basePkgPerAcre: 22,
    baseKkgPerAcre: 22,
    fymTonsPerAcre: 5,
    foliarSprayNote: '2% Potassium Nitrate (13:0:45) at boll development prevents reddening and boosts boll weight.',
    splitSchedule: [
      { stage: 'Basal (Sowing)', nPct: 25, pPct: 100, kPct: 50, timing: 'Day 0 — Along furrow ridge' },
      { stage: 'Square Formation', nPct: 40, pPct: 0, kPct: 25, timing: 'Day 30–35 — Ring placement' },
      { stage: 'Flowering & Boll Set', nPct: 35, pPct: 0, kPct: 25, timing: 'Day 60–65 — Irrigate lightly after' },
    ],
    harvestIndicators: [
      'Start first picking when 30%–40% of bolls are fully burst and lint is dry and fluffy.',
      'Wait until morning dew completely evaporates before picking to preserve lint grade.',
      'Keep stained or bollworm-damaged locks separate from clean white kapas.',
    ],
    cuttingAndHandling: [
      'Pick cleanly from bottom bolls upward so dried leaf trash does not fall onto open lower bolls.',
      'Collect in cotton cloth bags instead of polypropylene sacks to avoid plastic fiber contamination.',
      'Store dry seed cotton in clean shaded rooms with moisture below 10%.',
    ],
    storageMoistureTarget: '8.0%–10.0%',
  },
  {
    id: 'potato',
    name: 'Potato',
    season: 'Rabi / Cool',
    daysToHarvest: '85–110 days',
    targetMoisturePct: 'Skin-set cured tubers',
    baseNkgPerAcre: 60,
    basePkgPerAcre: 36,
    baseKkgPerAcre: 48,
    fymTonsPerAcre: 8,
    foliarSprayNote: '00:00:50 Sulphate of Potash (10 g/L) at 60–70 days enhances tuber size and skin strength.',
    splitSchedule: [
      { stage: 'Basal (Planting)', nPct: 50, pPct: 100, kPct: 100, timing: 'Day 0 — Place below seed tubers' },
      { stage: 'Earthing Up', nPct: 50, pPct: 0, kPct: 0, timing: 'Day 25–30 — Apply before ridging soil' },
    ],
    harvestIndicators: [
      'Cut haulms (vines) and stop irrigation 10–14 days before digging to harden tuber skin.',
      'Rub thumb firmly across sample tuber — skin should not peel or feather off.',
      'Dig when soil is moderately dry so clods crumble without bruising tubers.',
    ],
    cuttingAndHandling: [
      'Avoid lifting potatoes in mid-afternoon heat above 28°C to prevent sunscald.',
      'Cure tubers in cool shaded heaps (15°C–20°C) for 7–10 days so minor cuts suberize.',
      'Grade out bruised, greened, or blighted tubers before cold storage.',
    ],
    storageMoistureTarget: 'Cured tubers — 85%–90% RH at 4°C',
  },
];

export function computeFertilizerQuantities(
  crop: CropProfile,
  area: number,
  unit: 'acre' | 'hectare',
  fertility: 'Low' | 'Medium' | 'High'
) {
  const acres = unit === 'hectare' ? area * 2.47105 : area;
  const fertilityMultiplier = fertility === 'Low' ? 1.2 : fertility === 'High' ? 0.8 : 1.0;

  const targetN = crop.baseNkgPerAcre * acres * fertilityMultiplier;
  const targetP = crop.basePkgPerAcre * acres * fertilityMultiplier;
  const targetK = crop.baseKkgPerAcre * acres * fertilityMultiplier;

  // Standard commercial fertilizer conversion:
  // DAP (18% N, 46% P2O5), Urea (46% N), MOP (60% K2O)
  const dapKg = targetP / 0.46;
  const nFromDap = dapKg * 0.18;
  const remainingN = Math.max(0, targetN - nFromDap);
  const ureaKg = remainingN / 0.46;
  const mopKg = targetK / 0.6;
  const fymTons = crop.fymTonsPerAcre * acres;

  return {
    acres,
    targetN: Math.round(targetN * 10) / 10,
    targetP: Math.round(targetP * 10) / 10,
    targetK: Math.round(targetK * 10) / 10,
    dapKg: Math.round(dapKg * 10) / 10,
    ureaKg: Math.round(ureaKg * 10) / 10,
    mopKg: Math.round(mopKg * 10) / 10,
    fymTons: Math.round(fymTons * 10) / 10,
    dapBags: Math.round((dapKg / 50) * 10) / 10,
    ureaBags: Math.round((ureaKg / 45) * 10) / 10,
    mopBags: Math.round((mopKg / 50) * 10) / 10,
  };
}
