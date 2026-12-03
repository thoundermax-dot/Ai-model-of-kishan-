import { useState } from 'react';
import { Camera, MessageSquare, Sprout, Wheat } from 'lucide-react';
import type {
  AssistantLanguage,
  ChatMessage,
  CropDiagnosisResult,
  VoicePreset,
} from './lib/agriTypes.ts';
import { useVoiceAudio } from './lib/useVoiceAudio.ts';
import { LiveCameraScanner } from './components/LiveCameraScanner.tsx';
import { VoiceChatAssistant } from './components/VoiceChatAssistant.tsx';
import { HarvestFertilizerGuide } from './components/HarvestFertilizerGuide.tsx';

type ActiveTab = 'camera' | 'chat' | 'harvest';

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'welcome-1',
    role: 'assistant',
    text: 'Welcome to FieldPulse. Ask by voice or text about crop harvesting timing, disease prevention, irrigation, or exact fertilizer quantities per acre. You can also scan any leaf with your live camera first and ask follow-up questions here.',
    spokenSummary:
      'Welcome to FieldPulse. Speak or type any question about harvesting timing, crop health, disease prevention, or fertilizer quantity per acre.',
    timestamp: 'Ready',
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('camera');
  const [language, setLanguage] = useState<AssistantLanguage>('English');
  const [voicePreset, setVoicePreset] = useState<VoicePreset>('Kore');
  const [scanHistory, setScanHistory] = useState<CropDiagnosisResult[]>([]);
  const [activeDiagnosis, setActiveDiagnosis] = useState<CropDiagnosisResult | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);

  const voiceControls = useVoiceAudio();

  const handleDiagnosisComplete = (result: CropDiagnosisResult) => {
    setActiveDiagnosis(result);
    setScanHistory((prev) => [result, ...prev].slice(0, 8));
  };

  const handleAskFollowUp = (diagnosis: CropDiagnosisResult) => {
    setActiveDiagnosis(diagnosis);
    setActiveTab('chat');
  };

  const handleAppendMessages = (newMessages: ChatMessage[]) => {
    setMessages((prev) => [...prev, ...newMessages]);
  };

  return (
    <div className="min-h-screen bg-[#F7F8F5] text-[#111C15] flex flex-col">
      {/* Strict 3-Zone Top Bar (Desktop) / Compact 52px App Bar (Mobile) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-stone-200 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('camera')}
            className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-[#111C15] whitespace-nowrap shrink-0"
          >
            <Sprout className="w-5 h-5 text-emerald-700" />
            FieldPulse
          </button>

          {/* Zone 2: Clean Single-Line Nav Links (Desktop) */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                { key: 'camera', label: 'Camera Scan' },
                { key: 'chat', label: 'Voice & Chat' },
                { key: 'harvest', label: 'Harvest & Fertilizer' },
              ] as const
            ).map((item) => {
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    isActive
                      ? 'text-emerald-800 border-emerald-700 font-semibold'
                      : 'text-[#4B5950] border-transparent hover:text-[#111C15]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'camera' ? 'chat' : 'camera')}
            className="min-h-[40px] py-2 px-4 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            {activeTab === 'camera' ? 'Voice Assistant' : 'Scan Crop'}
          </button>
        </div>
      </header>

      {/* Main Content Container (Full 1440px desktop presence, padded bottom for mobile thumb bar) */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10">
        {activeTab === 'camera' && (
          <LiveCameraScanner
            language={language}
            voicePreset={voicePreset}
            scanHistory={scanHistory}
            activeDiagnosis={activeDiagnosis}
            onDiagnosisComplete={handleDiagnosisComplete}
            onSelectDiagnosis={setActiveDiagnosis}
            onAskFollowUp={handleAskFollowUp}
            voiceControls={voiceControls}
          />
        )}

        {activeTab === 'chat' && (
          <VoiceChatAssistant
            language={language}
            voicePreset={voicePreset}
            onLanguageChange={setLanguage}
            onVoiceChange={setVoicePreset}
            activeDiagnosis={activeDiagnosis}
            onClearDiagnosisContext={() => setActiveDiagnosis(null)}
            messages={messages}
            onAppendMessages={handleAppendMessages}
            voiceControls={voiceControls}
          />
        )}

        {activeTab === 'harvest' && (
          <HarvestFertilizerGuide
            language={language}
            voicePreset={voicePreset}
            voiceControls={voiceControls}
          />
        )}
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (60px height, <=15% aggregate sticky cap with 56px top bar) */}
      <nav
        aria-label="Mobile workspace tabs"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-15 bg-white/95 backdrop-blur-md border-t border-stone-200 grid grid-cols-3"
      >
        {(
          [
            { key: 'camera', label: 'Camera Scan', icon: Camera },
            { key: 'chat', label: 'Voice & Chat', icon: MessageSquare },
            { key: 'harvest', label: 'Harvest & NPK', icon: Wheat },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive ? 'text-emerald-800 font-semibold' : 'text-[#4B5950]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
