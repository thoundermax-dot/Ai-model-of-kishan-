export type AreaUnit = 'acre' | 'hectare';
export type GrowthStage = 'Seedling' | 'Vegetative' | 'Flowering / Fruiting' | 'Pre-Harvest / Maturity';
export type SoilFertility = 'Low' | 'Medium' | 'High';
export type AssistantLanguage = 'English' | 'Hindi' | 'Marathi' | 'Punjabi' | 'Spanish';
export type VoicePreset = 'Kore' | 'Puck' | 'Zephyr' | 'Charon';

export interface FertilizerDosageItem {
  name: string;
  npkGrade: string;
  ratePerUnit: string;
  totalQuantityForField: string;
  applicationMethod: string;
  timing: string;
  waterMixRatio: string;
}

export interface CropDiagnosisResult {
  id: string;
  timestamp: string;
  imageDataUrl: string;
  fieldArea: number;
  areaUnit: AreaUnit;
  growthStage: GrowthStage;
  cropName: string;
  healthStatus: 'Healthy' | 'Mild Stress' | 'Moderate Risk' | 'Severe Risk';
  conditionTitle: string;
  confidenceLabel: string;
  visualSymptoms: string[];
  conditionExplanation: string;
  immediateActions: string[];
  preventionMeasures: string[];
  organicOption: string;
  chemicalOption: string;
  harvestReadiness: string;
  harvestAdvice: string;
  preHarvestSafetyDays: number;
  fertilizerSummary: string;
  fertilizerPlan: FertilizerDosageItem[];
  spokenSummary: string;
  modelUsed: string;
  durationMs: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  imagePreview?: string;
  wasVoiceInput?: boolean;
  spokenSummary?: string;
}

export interface SampleCropSpecimen {
  id: string;
  label: string;
  crop: string;
  stage: GrowthStage;
  hint: string;
  imageUrl: string;
}

export interface CropProfile {
  id: string;
  name: string;
  season: string;
  daysToHarvest: string;
  targetMoisturePct: string;
  baseNkgPerAcre: number;
  basePkgPerAcre: number;
  baseKkgPerAcre: number;
  fymTonsPerAcre: number;
  foliarSprayNote: string;
  splitSchedule: Array<{
    stage: string;
    nPct: number;
    pPct: number;
    kPct: number;
    timing: string;
  }>;
  harvestIndicators: string[];
  cuttingAndHandling: string[];
  storageMoistureTarget: string;
}

export interface AiHarvestPlanResult {
  cropName: string;
  harvestWindowAdvice: string;
  nutrientStrategy: string;
  keyChecklist: string[];
  lossPreventionTips: string[];
  spokenBrief: string;
  modelUsed: string;
}
