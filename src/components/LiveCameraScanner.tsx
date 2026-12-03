import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Mic,
  RefreshCw,
  ShieldAlert,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import { SAMPLE_CROP_SPECIMENS } from '../data/agriData.ts';
import type {
  AreaUnit,
  AssistantLanguage,
  CropDiagnosisResult,
  GrowthStage,
  VoicePreset,
} from '../lib/agriTypes.ts';

interface LiveCameraScannerProps {
  language: AssistantLanguage;
  voicePreset: VoicePreset;
  scanHistory: CropDiagnosisResult[];
  activeDiagnosis: CropDiagnosisResult | null;
  onDiagnosisComplete: (result: CropDiagnosisResult) => void;
  onSelectDiagnosis: (result: CropDiagnosisResult) => void;
  onAskFollowUp: (diagnosis: CropDiagnosisResult) => void;
  voiceControls: {
    playingId: string | null;
    loadingTtsId: string | null;
    ttsError: string | null;
    speak: (id: string, text: string, voiceName: VoicePreset) => Promise<void>;
    stopSpeaking: () => void;
    isRecording: boolean;
    isTranscribing: boolean;
    audioLevel: number;
    micError: string | null;
    startRecording: (language: AssistantLanguage, onTranscript: (t: string) => void) => Promise<void>;
    stopRecording: () => void;
  };
}

const GROWTH_STAGES: GrowthStage[] = [
  'Seedling',
  'Vegetative',
  'Flowering / Fruiting',
  'Pre-Harvest / Maturity',
];

async function urlToBase64DataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not load sample image.'));
    };
    reader.onerror = () => reject(new Error('Could not read sample image.'));
    reader.readAsDataURL(blob);
  });
}

export function LiveCameraScanner({
  language,
  voicePreset,
  scanHistory,
  activeDiagnosis,
  onDiagnosisComplete,
  onSelectDiagnosis,
  onAskFollowUp,
  voiceControls,
}: LiveCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);

  const [fieldArea, setFieldArea] = useState<string>('2');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('acre');
  const [growthStage, setGrowthStage] = useState<GrowthStage>('Vegetative');
  const [farmerNote, setFarmerNote] = useState<string>('');

  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [diagnoseError, setDiagnoseError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      setCameraError(null);
      stopCamera();

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Live camera access is unavailable in this browser. Upload a crop photo or test a field specimen below.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        setCameraActive(true);
        window.requestAnimationFrame(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            void videoRef.current.play();
          }
        });
      } catch (err) {
        const denied = err instanceof Error && err.name === 'NotAllowedError';
        setCameraError(
          denied
            ? 'Camera permission was denied. Allow camera access in your browser address bar, or upload a photo below.'
            : 'No live camera detected on this device. Upload a leaf photo or scan one of the field specimens below.'
        );
      }
    },
    [facingMode, stopCamera]
  );

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const runDiagnosis = async (
    imageDataUrl: string,
    overrideStage?: GrowthStage,
    overrideNote?: string
  ) => {
    setIsDiagnosing(true);
    setDiagnoseError(null);
    setCapturedPreview(imageDataUrl);
    voiceControls.stopSpeaking();

    const parsedArea = Math.max(0.1, parseFloat(fieldArea) || 1);
    const stageToUse = overrideStage ?? growthStage;

    try {
      const response = await fetch('/api/agri/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: imageDataUrl,
          fieldArea: parsedArea,
          areaUnit,
          growthStage: stageToUse,
          note: (overrideNote ?? farmerNote).trim(),
          language,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Crop diagnosis failed.');
      }

      const fullResult: CropDiagnosisResult = {
        id: `scan-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        imageDataUrl,
        fieldArea: parsedArea,
        areaUnit,
        growthStage: stageToUse,
        ...data,
      };
      onDiagnosisComplete(fullResult);
    } catch (err) {
      setDiagnoseError(err instanceof Error ? err.message : 'Unable to analyze crop image.');
    } finally {
      setIsDiagnosing(false);
    }
  };

  const captureLiveFrameAndDiagnose = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !cameraActive) return;

    const width = video.videoWidth || 960;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    await runDiagnosis(dataUrl);
  };

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        stopCamera();
        void runDiagnosis(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSampleScan = async (imageUrl: string, stage: GrowthStage, hint: string) => {
    stopCamera();
    setGrowthStage(stage);
    try {
      const dataUrl = await urlToBase64DataUrl(imageUrl);
      await runDiagnosis(dataUrl, stage, hint);
    } catch (err) {
      setDiagnoseError(err instanceof Error ? err.message : 'Unable to load sample crop image.');
    }
  };

  const handleSwitchCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraActive) {
      void startCamera(next);
    }
  };

  const toggleVoiceNote = () => {
    if (voiceControls.isRecording) {
      voiceControls.stopRecording();
    } else {
      void voiceControls.startRecording(language, (transcript) => {
        setFarmerNote((prev) => (prev ? `${prev} ${transcript}` : transcript));
      });
    }
  };

  const statusTone = (status: CropDiagnosisResult['healthStatus']) => {
    if (status === 'Healthy') return { text: 'text-emerald-800', icon: CheckCircle2 };
    if (status === 'Mild Stress') return { text: 'text-amber-800', icon: AlertTriangle };
    return { text: 'text-red-800', icon: ShieldAlert };
  };

  return (
    <div className="space-y-6">
      {/* Main 2-Column Field Scanner + Diagnosis Report */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Live Camera Viewfinder + Field Context */}
        <section className="xl:col-span-5 bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-3">
            <div>
              <h1 className="text-base font-semibold text-[#111C15]">Live Camera Crop Health</h1>
              <p className="text-xs text-[#4B5950] mt-0.5">
                Point camera at leaves, stems, or ripening grain heads
              </p>
            </div>
            {cameraActive && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Flip
              </button>
            )}
          </div>

          {/* Camera / Captured Preview Viewport */}
          <div className="relative bg-[#0E1712] aspect-[4/3] w-full overflow-hidden flex items-center justify-center">
            <canvas ref={canvasRef} className="hidden" />

            {cameraActive ? (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {/* Crisp optical framing corners */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-6 border border-white/40 rounded-xl"
                />
              </>
            ) : capturedPreview ? (
              <img
                src={capturedPreview}
                alt="Captured crop leaf preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="px-6 text-center text-stone-300 space-y-3">
                <Camera className="w-9 h-9 mx-auto text-emerald-400" />
                <div>
                  <p className="text-sm font-medium text-white">Camera Ready for Field Inspection</p>
                  <p className="text-xs text-stone-300 mt-1 max-w-xs mx-auto leading-relaxed">
                    Start live camera to detect leaf disease, nutrient deficiency, or harvest maturity and compute exact fertilizer kg.
                  </p>
                </div>
              </div>
            )}

            {isDiagnosing && (
              <div className="absolute inset-0 bg-[#0E1712]/75 flex flex-col items-center justify-center gap-2 text-white px-4 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
                <p className="text-sm font-medium">Inspecting crop health &amp; calculating fertilizer plan...</p>
              </div>
            )}
          </div>

          {/* Primary Camera Controls (Touch-first >=44px targets) */}
          <div className="p-4 border-b border-stone-200 flex flex-wrap items-center gap-2.5">
            {!cameraActive ? (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="flex-1 min-h-[44px] py-2.5 px-4 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                Start Live Camera
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isDiagnosing}
                  onClick={() => void captureLiveFrameAndDiagnose()}
                  className="flex-1 min-h-[44px] py-2.5 px-4 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Camera className="w-4 h-4" />
                  Capture &amp; Diagnose
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="min-h-[44px] py-2.5 px-3.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <CameraOff className="w-4 h-4" />
                  Stop
                </button>
              </>
            )}

            <label className="min-h-[44px] py-2.5 px-4 text-xs font-medium text-stone-800 bg-white hover:bg-stone-50 border border-stone-300 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap">
              <Upload className="w-4 h-4" />
              Upload Photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </label>
          </div>

          {cameraError && (
            <div className="px-4 pt-3">
              <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900">
                {cameraError}
              </div>
            </div>
          )}

          {/* Field Size & Crop Stage Inputs for Exact Fertilizer Quantity Calculation */}
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="scan-field-area" className="block text-xs font-medium text-stone-700 mb-1">
                  Field Size
                </label>
                <input
                  id="scan-field-area"
                  type="number"
                  min={0.1}
                  step={0.5}
                  value={fieldArea}
                  onChange={(e) => setFieldArea(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label htmlFor="scan-area-unit" className="block text-xs font-medium text-stone-700 mb-1">
                  Unit
                </label>
                <select
                  id="scan-area-unit"
                  value={areaUnit}
                  onChange={(e) => setAreaUnit(e.target.value as AreaUnit)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-emerald-700"
                >
                  <option value="acre">Acres</option>
                  <option value="hectare">Hectares</option>
                </select>
              </div>

              <div>
                <label htmlFor="scan-stage" className="block text-xs font-medium text-stone-700 mb-1">
                  Growth Stage
                </label>
                <select
                  id="scan-stage"
                  value={growthStage}
                  onChange={(e) => setGrowthStage(e.target.value as GrowthStage)}
                  className="w-full min-h-[42px] px-2.5 py-2 text-xs border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-emerald-700"
                >
                  {GROWTH_STAGES.map((stage) => (
                    <option key={stage} value={stage}>
                      {stage}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="scan-note" className="block text-xs font-medium text-stone-700 mb-1">
                Optional Note or Spoken Question
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="scan-note"
                  type="text"
                  value={farmerNote}
                  onChange={(e) => setFarmerNote(e.target.value)}
                  placeholder="e.g. Yellowing started after heavy rain 3 days ago..."
                  className="flex-1 min-h-[44px] px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
                <button
                  type="button"
                  onClick={toggleVoiceNote}
                  disabled={voiceControls.isTranscribing}
                  aria-label={voiceControls.isRecording ? 'Stop recording note' : 'Speak observation'}
                  className={`min-h-[44px] min-w-[44px] px-3 rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    voiceControls.isRecording
                      ? 'bg-red-700 text-white'
                      : 'bg-stone-100 hover:bg-stone-200 text-stone-800'
                  }`}
                >
                  {voiceControls.isTranscribing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : voiceControls.isRecording ? (
                    <Square className="w-3.5 h-3.5" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">
                    {voiceControls.isRecording ? 'Stop' : 'Speak'}
                  </span>
                </button>
              </div>
              {voiceControls.micError && (
                <p className="text-xs text-red-700 mt-1.5">{voiceControls.micError}</p>
              )}
            </div>

            {/* Instant Field Specimen Bar */}
            <div className="pt-3 border-t border-stone-200">
              <div className="text-xs font-medium text-stone-700 mb-2.5">
                Or Test Live AI Vision on Field Specimens
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {SAMPLE_CROP_SPECIMENS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isDiagnosing}
                    onClick={() => void handleSampleScan(item.imageUrl, item.stage, item.hint)}
                    className="group text-left border border-stone-200 hover:border-emerald-600 rounded-xl overflow-hidden bg-stone-50 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-700"
                  >
                    <div className="aspect-[4/3] w-full bg-stone-200 overflow-hidden">
                      <img
                        src={item.imageUrl}
                        alt={item.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                      />
                    </div>
                    <div className="p-2.5">
                      <div className="text-xs font-semibold text-[#111C15] truncate">{item.crop}</div>
                      <div className="text-[11px] text-[#4B5950] truncate mt-0.5">{item.stage}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Structured Health Condition, Prevention & Exact Fertilizer Dosage Report */}
        <section className="xl:col-span-7 space-y-6">
          {diagnoseError && (
            <div
              role="alert"
              className="p-4 rounded-2xl border border-red-200 bg-red-50 text-xs text-red-900 flex items-start gap-2.5"
            >
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Diagnosis Error: </span>
                {diagnoseError}
              </div>
            </div>
          )}

          {!activeDiagnosis && !isDiagnosing && (
            <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-3">
              <h2 className="text-lg font-semibold text-[#111C15]">
                Instant Crop Condition, Prevention &amp; Fertilizer Dosing
              </h2>
              <p className="text-sm text-[#4B5950] max-w-lg mx-auto leading-relaxed">
                Start your camera and capture a crop leaf or select any field specimen on the left. You will receive:
              </p>
              <div className="pt-3 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left max-w-2xl mx-auto text-xs">
                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200">
                  <div className="font-semibold text-[#111C15]">01. Health Condition</div>
                  <p className="text-[#4B5950] mt-1 leading-relaxed">
                    Detects fungal blight, nutrient deficiency, pest stress, or harvest readiness directly from visual leaf cues.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200">
                  <div className="font-semibold text-[#111C15]">02. Prevention &amp; Treatment</div>
                  <p className="text-[#4B5950] mt-1 leading-relaxed">
                    Step-by-step immediate action, organic &amp; targeted treatment options, and pre-harvest safety intervals.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200">
                  <div className="font-semibold text-[#111C15]">03. Fertilizer Quantity</div>
                  <p className="text-[#4B5950] mt-1 leading-relaxed">
                    Exact kg/acre and total kg scaled to your field size, plus water mixing ratio and voice readout.
                  </p>
                </div>
              </div>
            </div>
          )}

          {isDiagnosing && !activeDiagnosis && (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
              <div className="h-5 w-48 bg-stone-100 rounded" />
              <div className="h-16 w-full bg-stone-100 rounded-xl" />
              <div className="h-36 w-full bg-stone-100 rounded-xl" />
              <div className="h-32 w-full bg-stone-100 rounded-xl" />
            </div>
          )}

          {activeDiagnosis && (() => {
            const tone = statusTone(activeDiagnosis.healthStatus);
            const StatusIcon = tone.icon;
            const ttsId = `diag-${activeDiagnosis.id}`;
            const isPlaying = voiceControls.playingId === ttsId;
            const isLoadingTts = voiceControls.loadingTtsId === ttsId;

            return (
              <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden divide-y divide-stone-200">
                {/* Header & Voice / Chat Actions */}
                <div className="p-5 flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B5950]">
                      <span className="font-semibold text-[#111C15]">{activeDiagnosis.cropName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeDiagnosis.growthStage}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {activeDiagnosis.fieldArea} {activeDiagnosis.areaUnit}
                        {activeDiagnosis.fieldArea !== 1 ? 's' : ''}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`inline-flex items-center gap-1 font-semibold ${tone.text}`}>
                        <StatusIcon className="w-3.5 h-3.5" />
                        {activeDiagnosis.healthStatus}
                      </span>
                    </div>
                    <h2 className="text-xl font-semibold text-[#111C15]">
                      {activeDiagnosis.conditionTitle}
                    </h2>
                    <p className="text-xs text-[#4B5950]">
                      {activeDiagnosis.confidenceLabel} · Scanned at {activeDiagnosis.timestamp}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isLoadingTts}
                      onClick={() =>
                        void voiceControls.speak(ttsId, activeDiagnosis.spokenSummary, voicePreset)
                      }
                      className={`min-h-[44px] py-2 px-4 text-xs font-semibold rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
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
                          Listen to Advice
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onAskFollowUp(activeDiagnosis)}
                      className="min-h-[44px] py-2 px-4 text-xs font-medium text-stone-800 bg-white hover:bg-stone-50 border border-stone-300 rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <MessageSquare className="w-4 h-4" />
                      Ask in Chat
                    </button>
                  </div>
                </div>

                {voiceControls.ttsError && (
                  <div className="px-5 py-3 bg-amber-50 text-xs text-amber-900">
                    {voiceControls.ttsError}
                  </div>
                )}

                {/* Condition & Observed Symptoms */}
                <div className="p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#111C15]">
                    Condition Analysis &amp; Observed Signs
                  </h3>
                  <p className="text-sm text-[#313E36] leading-relaxed">
                    {activeDiagnosis.conditionExplanation}
                  </p>
                  {activeDiagnosis.visualSymptoms.length > 0 && (
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs text-[#313E36]">
                      {activeDiagnosis.visualSymptoms.map((symptom, idx) => (
                        <li
                          key={idx}
                          className="px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg"
                        >
                          {symptom}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Exact Fertilizer Quantity Plan */}
                <div className="p-5 space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#111C15]">
                      Exact Fertilizer Quantity Plan
                    </h3>
                    <span className="text-xs font-mono tabular-nums text-emerald-800 font-medium">
                      Scaled for {activeDiagnosis.fieldArea} {activeDiagnosis.areaUnit}
                      {activeDiagnosis.fieldArea !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <p className="text-xs text-[#4B5950] leading-relaxed">
                    {activeDiagnosis.fertilizerSummary}
                  </p>

                  {activeDiagnosis.fertilizerPlan.length > 0 && (
                    <div className="overflow-x-auto border border-stone-200 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-stone-50 border-b border-stone-200 text-[#4B5950] font-medium">
                            <th className="py-2.5 px-3.5">Fertilizer</th>
                            <th className="py-2.5 px-3">Rate / {activeDiagnosis.areaUnit}</th>
                            <th className="py-2.5 px-3">Total for Field</th>
                            <th className="py-2.5 px-3">Method &amp; Water Mix</th>
                            <th className="py-2.5 px-3.5">Timing</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-200">
                          {activeDiagnosis.fertilizerPlan.map((item, idx) => (
                            <tr key={idx} className="hover:bg-stone-50/70">
                              <td className="py-2.5 px-3.5">
                                <div className="font-semibold text-[#111C15]">{item.name}</div>
                                <div className="font-mono text-[11px] text-[#4B5950]">{item.npkGrade}</div>
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-stone-800">
                                {item.ratePerUnit}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-emerald-800">
                                {item.totalQuantityForField}
                              </td>
                              <td className="py-2.5 px-3 text-stone-700">
                                <div>{item.applicationMethod}</div>
                                <div className="text-[11px] text-[#4B5950] font-mono">
                                  {item.waterMixRatio}
                                </div>
                              </td>
                              <td className="py-2.5 px-3.5 text-stone-700">{item.timing}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Immediate Treatment & Prevention */}
                <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-[#111C15]">Immediate Actions</h3>
                    <ol className="space-y-2 text-xs text-[#313E36] leading-relaxed">
                      {activeDiagnosis.immediateActions.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="font-mono tabular-nums font-semibold text-emerald-800 shrink-0">
                            0{idx + 1}.
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-[#111C15]">Prevention &amp; Hygiene</h3>
                    <ul className="space-y-2 text-xs text-[#313E36] leading-relaxed">
                      {activeDiagnosis.preventionMeasures.map((measure, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-stone-400 shrink-0">—</span>
                          <span>{measure}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Organic vs Chemical + Harvest Readiness */}
                <div className="p-5 space-y-4 bg-stone-50/60">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-3.5 bg-white border border-stone-200 rounded-xl">
                      <div className="font-semibold text-emerald-800">Organic / Bio Option</div>
                      <p className="text-[#313E36] mt-1 leading-relaxed">
                        {activeDiagnosis.organicOption}
                      </p>
                    </div>
                    <div className="p-3.5 bg-white border border-stone-200 rounded-xl">
                      <div className="font-semibold text-[#111C15]">Targeted Treatment Option</div>
                      <p className="text-[#313E36] mt-1 leading-relaxed">
                        {activeDiagnosis.chemicalOption}
                      </p>
                    </div>
                  </div>

                  <div className="p-4 bg-white border border-stone-200 rounded-xl flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 max-w-xl">
                      <div className="text-xs font-semibold text-[#111C15]">
                        Harvest Readiness: {activeDiagnosis.harvestReadiness}
                      </div>
                      <p className="text-xs text-[#4B5950] leading-relaxed">
                        {activeDiagnosis.harvestAdvice}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-[#4B5950]">Pre-Harvest Safety Wait</div>
                      <div className="text-base font-mono tabular-nums font-semibold text-[#111C15]">
                        {activeDiagnosis.preHarvestSafetyDays} days
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Recent Scan History */}
          {scanHistory.length > 1 && (
            <div className="bg-white border border-stone-200 rounded-2xl p-4">
              <div className="text-xs font-semibold text-[#111C15] mb-3">
                Recent Field Scans ({scanHistory.length})
              </div>
              <div className="flex items-center gap-3 overflow-x-auto pb-1">
                {scanHistory.map((item) => {
                  const isSelected = activeDiagnosis?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setCapturedPreview(item.imageDataUrl);
                        onSelectDiagnosis(item);
                      }}
                      className={`shrink-0 flex items-center gap-2.5 p-2 pr-3 rounded-xl border text-left transition-colors ${
                        isSelected
                          ? 'border-emerald-700 bg-emerald-50/50'
                          : 'border-stone-200 bg-white hover:bg-stone-50'
                      }`}
                    >
                      <img
                        src={item.imageDataUrl}
                        alt={item.cropName}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-lg object-cover bg-stone-200"
                      />
                      <div>
                        <div className="text-xs font-semibold text-[#111C15]">{item.cropName}</div>
                        <div className="text-[11px] text-[#4B5950]">
                          {item.healthStatus} · {item.timestamp}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
