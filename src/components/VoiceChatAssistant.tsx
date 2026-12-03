import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ImagePlus,
  Loader2,
  Mic,
  Send,
  ShieldAlert,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { QUICK_FARMING_PROMPTS } from '../data/agriData.ts';
import type {
  AssistantLanguage,
  ChatMessage,
  CropDiagnosisResult,
  VoicePreset,
} from '../lib/agriTypes.ts';

interface VoiceChatAssistantProps {
  language: AssistantLanguage;
  voicePreset: VoicePreset;
  onLanguageChange: (lang: AssistantLanguage) => void;
  onVoiceChange: (voice: VoicePreset) => void;
  activeDiagnosis: CropDiagnosisResult | null;
  onClearDiagnosisContext: () => void;
  messages: ChatMessage[];
  onAppendMessages: (newMessages: ChatMessage[]) => void;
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

const LANGUAGES: AssistantLanguage[] = ['English', 'Hindi', 'Marathi', 'Punjabi', 'Spanish'];
const VOICES: VoicePreset[] = ['Kore', 'Puck', 'Zephyr', 'Charon'];

export function VoiceChatAssistant({
  language,
  voicePreset,
  onLanguageChange,
  onVoiceChange,
  activeDiagnosis,
  onClearDiagnosisContext,
  messages,
  onAppendMessages,
  voiceControls,
}: VoiceChatAssistantProps) {
  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const sendMessage = async (
    textOverride?: string,
    wasVoiceInput = false
  ) => {
    const cleanText = (textOverride ?? inputText).trim();
    const imgPayload = attachedImage;
    if ((!cleanText && !imgPayload) || isSending) return;

    setChatError(null);
    setInputText('');
    setAttachedImage(null);
    voiceControls.stopSpeaking();

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: cleanText || 'Please inspect this crop photo and advise on health and fertilizer.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      imagePreview: imgPayload ?? undefined,
      wasVoiceInput,
    };

    onAppendMessages([userMsg]);
    setIsSending(true);

    const activeContextSummary = activeDiagnosis
      ? `Crop: ${activeDiagnosis.cropName} (${activeDiagnosis.growthStage}, ${activeDiagnosis.fieldArea} ${activeDiagnosis.areaUnit}s). Condition: ${activeDiagnosis.conditionTitle} (${activeDiagnosis.healthStatus}). Fertilizer Summary: ${activeDiagnosis.fertilizerSummary}. Harvest Readiness: ${activeDiagnosis.harvestReadiness}.`
      : '';

    try {
      const response = await fetch('/api/agri/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg.text,
          imageBase64: imgPayload || undefined,
          language,
          activeDiagnosisSummary: activeContextSummary,
          history: [...messages, userMsg].slice(-8).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Chat request failed.');
      }

      const assistantMsg: ChatMessage = {
        id: `asst-${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        spokenSummary: data.spokenSummary || data.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      onAppendMessages([assistantMsg]);

      if (autoSpeak && assistantMsg.spokenSummary) {
        void voiceControls.speak(assistantMsg.id, assistantMsg.spokenSummary, voicePreset);
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to get farming advice right now.');
    } finally {
      setIsSending(false);
    }
  };

  const handleVoiceButton = () => {
    if (voiceControls.isRecording) {
      voiceControls.stopRecording();
    } else {
      void voiceControls.startRecording(language, (transcript) => {
        void sendMessage(transcript, true);
      });
    }
  };

  const handleAttachPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAttachedImage(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Sidebar Panel: Voice Settings & Quick Farming Questions */}
      <aside className="xl:col-span-4 space-y-4">
        <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div>
            <h1 className="text-base font-semibold text-[#111C15]">
              AI Farming &amp; Harvest Voice Assistant
            </h1>
            <p className="text-xs text-[#4B5950] mt-1 leading-relaxed">
              Speak naturally or type questions about harvesting readiness, pest prevention, irrigation, and exact fertilizer quantities.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="chat-lang" className="block text-xs font-medium text-stone-700 mb-1">
                Language
              </label>
              <select
                id="chat-lang"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as AssistantLanguage)}
                className="w-full min-h-[42px] px-2.5 py-2 text-xs border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-emerald-700"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="chat-voice" className="block text-xs font-medium text-stone-700 mb-1">
                Voice Tone
              </label>
              <select
                id="chat-voice"
                value={voicePreset}
                onChange={(e) => onVoiceChange(e.target.value as VoicePreset)}
                className="w-full min-h-[42px] px-2.5 py-2 text-xs border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-emerald-700"
              >
                {VOICES.map((voice) => (
                  <option key={voice} value={voice}>
                    {voice}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setAutoSpeak((v) => !v);
              if (autoSpeak) voiceControls.stopSpeaking();
            }}
            className={`w-full min-h-[44px] px-3.5 py-2 text-xs font-medium rounded-xl border inline-flex items-center justify-between transition-colors ${
              autoSpeak
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-stone-50 border-stone-200 text-stone-700'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {autoSpeak ? <Volume2 className="w-4 h-4 text-emerald-700" /> : <VolumeX className="w-4 h-4" />}
              Auto-Speak Replies
            </span>
            <span className="font-mono text-[11px]">{autoSpeak ? 'ON' : 'OFF'}</span>
          </button>

          {/* Big Ergonomic Voice Talk Button */}
          <div className="pt-2 border-t border-stone-200 space-y-2.5">
            <button
              type="button"
              disabled={voiceControls.isTranscribing || isSending}
              onClick={handleVoiceButton}
              className={`w-full min-h-[52px] px-4 py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap ${
                voiceControls.isRecording
                  ? 'bg-red-700 hover:bg-red-800 text-white'
                  : 'bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-50'
              }`}
            >
              {voiceControls.isTranscribing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Transcribing Speech...
                </>
              ) : voiceControls.isRecording ? (
                <>
                  <Square className="w-4 h-4" />
                  Stop &amp; Send Voice Question
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  Tap to Speak Question
                </>
              )}
            </button>

            {/* Live Audio Level Bars while Recording */}
            {voiceControls.isRecording && (
              <div className="flex items-center justify-center gap-1 h-7" aria-label="Listening audio level">
                {[0.35, 0.6, 0.9, 1.0, 0.85, 0.55, 0.4].map((weight, idx) => {
                  const pct = Math.max(18, Math.min(100, Math.round(voiceControls.audioLevel * weight * 140)));
                  return (
                    <span
                      key={idx}
                      style={{ height: `${pct}%` }}
                      className="w-1.5 rounded-full bg-red-600 transition-all duration-75"
                    />
                  );
                })}
                <span className="ml-2 text-xs text-red-700 font-medium">Listening...</span>
              </div>
            )}

            {voiceControls.micError && (
              <p className="text-xs text-red-700">{voiceControls.micError}</p>
            )}
          </div>
        </section>

        {/* Quick Starter Questions */}
        <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-2.5">
          <h2 className="text-xs font-semibold text-[#111C15]">Quick Field Questions</h2>
          <div className="space-y-2">
            {QUICK_FARMING_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={isSending}
                onClick={() => void sendMessage(item.question, false)}
                className="w-full text-left p-3 rounded-xl border border-stone-200 hover:border-emerald-600 hover:bg-emerald-50/40 transition-colors"
              >
                <div className="text-xs font-semibold text-[#111C15]">{item.label}</div>
                <div className="text-[11px] text-[#4B5950] mt-0.5 line-clamp-2">{item.question}</div>
              </button>
            ))}
          </div>
        </section>
      </aside>

      {/* Right Main Chat Thread */}
      <section className="xl:col-span-8 bg-white border border-stone-200 rounded-2xl flex flex-col min-h-[600px] max-h-[78vh] overflow-hidden">
        {/* Active Camera Diagnosis Context Header */}
        {activeDiagnosis && (
          <div className="px-5 py-3 bg-emerald-50/70 border-b border-emerald-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={activeDiagnosis.imageDataUrl}
                alt={activeDiagnosis.cropName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg object-cover border border-emerald-200 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-emerald-950 truncate">
                  Active Camera Scan: {activeDiagnosis.cropName} — {activeDiagnosis.conditionTitle}
                </div>
                <div className="text-[11px] text-emerald-800 truncate">
                  {activeDiagnosis.healthStatus} · {activeDiagnosis.fieldArea} {activeDiagnosis.areaUnit}s · Follow-up answers use this diagnosis
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClearDiagnosisContext}
              aria-label="Detach camera scan context"
              className="p-2 text-emerald-800 hover:text-emerald-950 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isPlaying = voiceControls.playingId === msg.id;
            const isLoadingTts = voiceControls.loadingTtsId === msg.id;

            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] sm:max-w-[78%] rounded-2xl p-4 space-y-2.5 ${
                    isUser
                      ? 'bg-emerald-800 text-white'
                      : 'bg-stone-50 border border-stone-200 text-[#111C15]'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between gap-4 text-[11px] ${
                      isUser ? 'text-emerald-100' : 'text-[#4B5950]'
                    }`}
                  >
                    <span>
                      {isUser ? (msg.wasVoiceInput ? 'You (Voice)' : 'You') : 'FieldPulse Advisor'}
                    </span>
                    <span className="font-mono tabular-nums">{msg.timestamp}</span>
                  </div>

                  {msg.imagePreview && (
                    <img
                      src={msg.imagePreview}
                      alt="Attached crop photo"
                      referrerPolicy="no-referrer"
                      className="w-48 h-36 object-cover rounded-xl border border-white/20"
                    />
                  )}

                  <div className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</div>

                  {!isUser && (
                    <div className="pt-1 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isLoadingTts}
                        onClick={() =>
                          void voiceControls.speak(
                            msg.id,
                            msg.spokenSummary || msg.text,
                            voicePreset
                          )
                        }
                        className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          isPlaying
                            ? 'bg-stone-900 text-white'
                            : 'bg-white hover:bg-stone-100 border border-stone-200 text-stone-800'
                        }`}
                      >
                        {isLoadingTts ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Loading Voice
                          </>
                        ) : isPlaying ? (
                          <>
                            <Square className="w-3 h-3" />
                            Stop Voice
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
                            Play Voice
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {isSending && (
            <div className="flex justify-start">
              <div className="bg-stone-50 border border-stone-200 rounded-2xl px-4 py-3 text-xs text-[#4B5950] inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                Preparing farming &amp; fertilizer guidance...
              </div>
            </div>
          )}

          {chatError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-xs text-red-900 flex items-start gap-2"
            >
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{chatError}</span>
            </div>
          )}

          {voiceControls.ttsError && (
            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900">
              {voiceControls.ttsError}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Bottom Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="p-4 border-t border-stone-200 bg-white space-y-2.5"
        >
          {attachedImage && (
            <div className="inline-flex items-center gap-2 p-1.5 pr-2.5 bg-stone-100 rounded-xl border border-stone-200">
              <img
                src={attachedImage}
                alt="Attachment preview"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg object-cover"
              />
              <span className="text-xs text-stone-700">Crop photo attached</span>
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                aria-label="Remove attached photo"
                className="text-stone-500 hover:text-stone-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <label
              title="Attach crop photo"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-stone-300 bg-white hover:bg-stone-50 inline-flex items-center justify-center text-stone-700 cursor-pointer shrink-0 transition-colors"
            >
              <ImagePlus className="w-4 h-4" />
              <input
                type="file"
                accept="image/*"
                onChange={handleAttachPhoto}
                className="hidden"
              />
            </label>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={`Ask about harvesting, disease prevention, or fertilizer kg (${language})...`}
              className="flex-1 min-h-[44px] px-3.5 py-2 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />

            <button
              type="button"
              onClick={handleVoiceButton}
              disabled={voiceControls.isTranscribing || isSending}
              aria-label={voiceControls.isRecording ? 'Stop recording' : 'Speak question'}
              className={`min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center shrink-0 transition-colors ${
                voiceControls.isRecording
                  ? 'bg-red-700 text-white'
                  : 'bg-stone-100 hover:bg-stone-200 text-stone-800'
              }`}
            >
              {voiceControls.isRecording ? (
                <Square className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>

            <button
              type="submit"
              disabled={isSending || (!inputText.trim() && !attachedImage)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-xl inline-flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
