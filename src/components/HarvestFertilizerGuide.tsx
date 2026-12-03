import { useMemo, useState } from 'react';
import { CheckCircle2, Loader2, ShieldAlert, Square, Volume2 } from 'lucide-react';
import { CROP_PROFILES, computeFertilizerQuantities } from '../data/agriData.ts';
import type {
  AiHarvestPlanResult,
  AreaUnit,
  AssistantLanguage,
  SoilFertility,
  VoicePreset,
} from '../lib/agriTypes.ts';

interface HarvestFertilizerGuideProps {
  language: AssistantLanguage;
  voicePreset: VoicePreset;
  voiceControls: {
    playingId: string | null;
    loadingTtsId: string | null;
    ttsError: string | null;
    speak: (id: string, text: string, voiceName: VoicePreset) => Promise<void>;
    stopSpeaking: () => void;
  };
}

export function HarvestFertilizerGuide({
  language,
  voicePreset,
  voiceControls,
}: HarvestFertilizerGuideProps) {
  const [selectedCropId, setSelectedCropId] = useState(CROP_PROFILES[0].id);
  const [fieldArea, setFieldArea] = useState('2.5');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('acre');
  const [soilFertility, setSoilFertility] = useState<SoilFertility>('Medium');

  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [aiPlan, setAiPlan] = useState<AiHarvestPlanResult | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);

  const crop = CROP_PROFILES.find((c) => c.id === selectedCropId) ?? CROP_PROFILES[0];
  const numericArea = Math.max(0.1, parseFloat(fieldArea) || 1);

  const calc = useMemo(
    () => computeFertilizerQuantities(crop, numericArea, areaUnit, soilFertility),
    [crop, numericArea, areaUnit, soilFertility]
  );

  const generateAiPlan = async () => {
    setIsGeneratingPlan(true);
    setPlanError(null);
    voiceControls.stopSpeaking();

    try {
      const response = await fetch('/api/agri/harvest-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropName: crop.name,
          fieldArea: numericArea,
          areaUnit,
          soilFertility,
          ureaKg: calc.ureaKg,
          dapKg: calc.dapKg,
          mopKg: calc.mopKg,
          language,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not generate harvest plan.');
      }
      setAiPlan(data as AiHarvestPlanResult);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Unable to generate tailored plan.');
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const guideReadoutText = aiPlan?.spokenBrief
    ? aiPlan.spokenBrief
    : `For ${numericArea} ${areaUnit}s of ${crop.name} with ${soilFertility.toLowerCase()} soil fertility, apply ${calc.dapKg} kilograms of DAP, ${calc.ureaKg} kilograms of Urea across split doses, and ${calc.mopKg} kilograms of MOP. Harvest when ${crop.harvestIndicators[0]} Target storage moisture is ${crop.storageMoistureTarget}.`;

  const ttsId = `harvest-${crop.id}-${numericArea}-${areaUnit}-${soilFertility}`;
  const isPlaying = voiceControls.playingId === ttsId;
  const isLoadingTts = voiceControls.loadingTtsId === ttsId;

  return (
    <div className="space-y-6">
      {/* Crop Selector & Field Area Input Bar */}
      <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-base font-semibold text-[#111C15]">
              Fertilizer Quantity Calculator &amp; Harvesting Guide
            </h1>
            <p className="text-xs text-[#4B5950] mt-1">
              Compute exact Urea, DAP, MOP, and compost quantities for your field size, split schedules, and optimal harvest readiness signs.
            </p>
          </div>

          <button
            type="button"
            disabled={isLoadingTts}
            onClick={() => void voiceControls.speak(ttsId, guideReadoutText, voicePreset)}
            className={`min-h-[44px] py-2 px-4 text-xs font-semibold rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
              isPlaying
                ? 'bg-stone-900 text-white'
                : 'bg-emerald-700 hover:bg-emerald-800 text-white'
            }`}
          >
            {isLoadingTts ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating Voice
              </>
            ) : isPlaying ? (
              <>
                <Square className="w-3.5 h-3.5" />
                Stop Voice
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" />
                Listen to Guide
              </>
            )}
          </button>
        </div>

        {/* Interactive Crop Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {CROP_PROFILES.map((item) => {
            const active = item.id === crop.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedCropId(item.id);
                  setAiPlan(null);
                }}
                className={`min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#111C15] text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {item.name}
              </button>
            );
          })}
        </div>

        {/* Field Size & Fertility Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2 border-t border-stone-200">
          <div>
            <label htmlFor="calc-area" className="block text-xs font-medium text-stone-700 mb-1">
              Field Area
            </label>
            <input
              id="calc-area"
              type="number"
              min={0.1}
              step={0.5}
              value={fieldArea}
              onChange={(e) => setFieldArea(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label htmlFor="calc-unit" className="block text-xs font-medium text-stone-700 mb-1">
              Area Unit
            </label>
            <select
              id="calc-unit"
              value={areaUnit}
              onChange={(e) => setAreaUnit(e.target.value as AreaUnit)}
              className="w-full min-h-[44px] px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white focus:outline-none focus:border-emerald-700"
            >
              <option value="acre">Acres</option>
              <option value="hectare">Hectares</option>
            </select>
          </div>

          <div>
            <span className="block text-xs font-medium text-stone-700 mb-1">Soil Fertility</span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-stone-100 rounded-xl border border-stone-200 min-h-[44px]">
              {(['Low', 'Medium', 'High'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setSoilFertility(level)}
                  className={`text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    soilFertility === level
                      ? 'bg-white text-[#111C15] shadow-xs'
                      : 'text-stone-600 hover:text-[#111C15]'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              disabled={isGeneratingPlan}
              onClick={() => void generateAiPlan()}
              className="w-full min-h-[44px] py-2.5 px-4 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              {isGeneratingPlan ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Building AI Plan...
                </>
              ) : (
                'Generate AI Field Plan'
              )}
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column Exact Fertilizer Quantity Summary */}
      <section aria-label="Calculated total fertilizer quantities" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-[#4B5950]">Urea (46% N)</div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#111C15]">
            {calc.ureaKg} kg
          </div>
          <div className="mt-1 text-xs text-[#4B5950] font-mono tabular-nums">
            ~{calc.ureaBags} bags (45 kg) · Target N: {calc.targetN} kg
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-[#4B5950]">DAP (18-46-0)</div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#111C15]">
            {calc.dapKg} kg
          </div>
          <div className="mt-1 text-xs text-[#4B5950] font-mono tabular-nums">
            ~{calc.dapBags} bags (50 kg) · Target P₂O₅: {calc.targetP} kg
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-[#4B5950]">MOP Potash (60% K₂O)</div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#111C15]">
            {calc.mopKg} kg
          </div>
          <div className="mt-1 text-xs text-[#4B5950] font-mono tabular-nums">
            ~{calc.mopBags} bags (50 kg) · Target K₂O: {calc.targetK} kg
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-[#4B5950]">Organic FYM / Compost</div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#111C15]">
            {calc.fymTons} tons
          </div>
          <div className="mt-1 text-xs text-[#4B5950]">
            Apply 14 days before sowing · {crop.season}
          </div>
        </div>
      </section>

      {/* Split Application Schedule + Harvest Guide 2-Column Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Split Fertilizer Schedule */}
        <section className="xl:col-span-7 bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-200">
            <h2 className="text-sm font-semibold text-[#111C15]">
              Split Application Schedule — {crop.name} ({numericArea} {areaUnit}
              {numericArea !== 1 ? 's' : ''})
            </h2>
            <p className="text-xs text-[#4B5950] mt-0.5">
              Foliar micronutrient note: {crop.foliarSprayNote}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-[#4B5950] font-medium">
                  <th className="py-3 px-5">Application Stage</th>
                  <th className="py-3 px-3 text-right">Urea (kg)</th>
                  <th className="py-3 px-3 text-right">DAP (kg)</th>
                  <th className="py-3 px-3 text-right">MOP (kg)</th>
                  <th className="py-3 px-5">Recommended Timing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {crop.splitSchedule.map((split) => {
                  const splitUrea = Math.round(((calc.ureaKg * split.nPct) / 100) * 10) / 10;
                  const splitDap = Math.round(((calc.dapKg * split.pPct) / 100) * 10) / 10;
                  const splitMop = Math.round(((calc.mopKg * split.kPct) / 100) * 10) / 10;
                  return (
                    <tr key={split.stage} className="hover:bg-stone-50/60">
                      <td className="py-3 px-5 font-semibold text-[#111C15]">{split.stage}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-800 font-medium">
                        {splitUrea}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-800">
                        {splitDap}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-800">
                        {splitMop}
                      </td>
                      <td className="py-3 px-5 text-[#4B5950]">{split.timing}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Harvest Readiness & Handling Guide */}
        <section className="xl:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div className="pb-3 border-b border-stone-200">
            <div className="text-xs text-[#4B5950]">
              {crop.daysToHarvest} · Harvest Moisture: <span className="font-mono text-[#111C15]">{crop.targetMoisturePct}</span>
            </div>
            <h2 className="text-base font-semibold text-[#111C15] mt-1">
              {crop.name} Harvesting &amp; Storage Guide
            </h2>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-[#111C15]">Harvest Readiness Indicators</h3>
            <ul className="space-y-2 text-xs text-[#313E36] leading-relaxed">
              {crop.harvestIndicators.map((ind, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{ind}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2 pt-3 border-t border-stone-200">
            <h3 className="text-xs font-semibold text-[#111C15]">Cutting, Drying &amp; Loss Prevention</h3>
            <ul className="space-y-2 text-xs text-[#313E36] leading-relaxed">
              {crop.cuttingAndHandling.map((tip, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-mono tabular-nums font-semibold text-emerald-800 shrink-0">
                    0{idx + 1}.
                  </span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-3 border-t border-stone-200 flex items-center justify-between text-xs">
            <span className="text-[#4B5950]">Safe Storage Target</span>
            <span className="font-mono font-semibold text-[#111C15]">
              {crop.storageMoistureTarget}
            </span>
          </div>
        </section>
      </div>

      {/* Optional Tailored AI Field Plan Output */}
      {planError && (
        <div
          role="alert"
          className="p-4 rounded-2xl border border-red-200 bg-red-50 text-xs text-red-900 flex items-start gap-2"
        >
          <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
          <span>{planError}</span>
        </div>
      )}

      {aiPlan && (
        <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-200">
            <div>
              <div className="text-xs text-emerald-800 font-medium">
                Tailored AI Execution Brief · {language}
              </div>
              <h2 className="text-base font-semibold text-[#111C15] mt-0.5">
                {aiPlan.cropName} — {numericArea} {areaUnit}
                {numericArea !== 1 ? 's' : ''} Action Plan
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-sm text-[#313E36]">
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-[#111C15]">Harvest Window Strategy</h3>
              <p className="text-xs leading-relaxed">{aiPlan.harvestWindowAdvice}</p>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-[#111C15]">Fertilizer Execution Strategy</h3>
              <p className="text-xs leading-relaxed">{aiPlan.nutrientStrategy}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-3 border-t border-stone-200 text-xs text-[#313E36]">
            <div className="space-y-2">
              <h3 className="font-semibold text-[#111C15]">Pre-Harvest Field Checklist</h3>
              <ul className="space-y-1.5">
                {aiPlan.keyChecklist.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-emerald-800">0{idx + 1}.</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold text-[#111C15]">Yield &amp; Quality Loss Prevention</h3>
              <ul className="space-y-1.5">
                {aiPlan.lossPreventionTips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-stone-400">—</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
