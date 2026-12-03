import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const TEXT_VISION_MODEL = 'gemini-4-hydrogen';
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir']);

let sharedAi: GoogleGenAI | null = null;
let sharedTtsAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in Settings > Secrets.'
    );
  }
  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedAi;
}

// Dedicated module-scope v1beta client required for Gemini 3.8 TTS speechMetadata & speechConfig
function getTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in Settings > Secrets.'
    );
  }
  if (!sharedTtsAi) {
    sharedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedTtsAi;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'API authentication failed. Check your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'API rate limit reached. Wait a few seconds and try again.',
    };
  }
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: raw };
  }
  return { status: 500, message: raw || 'Unable to process AI request.' };
}

function stripDataUrlPrefix(dataUrl: string): { mimeType: string; data: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: dataUrl };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      app: 'FieldPulse',
      models: {
        visionAndChat: TEXT_VISION_MODEL,
        transcribe: TRANSCRIBE_MODEL,
        tts: TTS_MODEL,
      },
    });
  });

  // 1. Live Camera / Photo Crop Health Diagnosis + Prevention + Exact Fertilizer Quantity Plan
  app.post('/api/agri/diagnose', async (req: Request, res: Response) => {
    const started = Date.now();
    try {
      const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
      if (!imageBase64) {
        res.status(400).json({ error: 'A captured camera frame or crop image is required.' });
        return;
      }

      const fieldArea = Math.max(0.1, Math.min(5000, Number(req.body?.fieldArea) || 1));
      const areaUnit = req.body?.areaUnit === 'hectare' ? 'hectare' : 'acre';
      const growthStage =
        typeof req.body?.growthStage === 'string' && req.body.growthStage.trim()
          ? req.body.growthStage.trim()
          : 'Vegetative';
      const userNote = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
      const language =
        typeof req.body?.language === 'string' && req.body.language.trim()
          ? req.body.language.trim()
          : 'English';

      const { mimeType, data } = stripDataUrlPrefix(imageBase64);
      const ai = getAiClient();

      const prompt = `You are a Senior Field Agronomist and Plant Pathologist assisting a farmer via live camera inspection.
Analyze this plant / crop image carefully and provide a practical, accurate agricultural diagnosis and fertilizer dosage plan.

Context from the farmer:
- Field Area: ${fieldArea} ${areaUnit}(s)
- Crop Growth Stage: ${growthStage}
- Preferred Response Language: ${language}
${userNote ? `- Farmer Question / Observation: "${userNote}"` : ''}

Instructions:
1. Identify the crop species and assess its exact health condition (Healthy, Mild Stress, Moderate Risk, or Severe Risk). If the image does not clearly show a plant/crop, explain clearly what is seen and give general inspection tips.
2. Describe concrete visible symptoms (lesion shapes, chlorosis patterns, maturity color, pests, moisture stress).
3. Provide actionable immediate treatment steps, clear prevention measures, one organic option, and one targeted chemical/fungicide option with safe dosing.
4. Provide harvesting readiness assessment and practical harvesting/pre-harvest advice (including safe pre-harvest waiting interval in days if spraying is recommended; 0 if healthy or organic-safe).
5. Provide an EXACT fertilizer quantity plan scaled BOTH per ${areaUnit} AND exact total kg or liters required for the farmer's ${fieldArea} ${areaUnit}(s) field (e.g., Urea 46-0-0, DAP 18-46-0, MOP 0-0-60, NPK 19-19-19 foliar, Zinc/Calcium micronutrients as appropriate for the diagnosed condition and growth stage). If the crop is at Pre-Harvest / Maturity and needs no more soil fertilizer, explicitly state "0 kg — stop nitrogen before harvest" and advise post-harvest soil replenishment instead.
6. Write every text field in natural, clear ${language} (keep healthStatus strictly one of: "Healthy", "Mild Stress", "Moderate Risk", "Severe Risk").
7. Write spokenSummary as a warm, concise 3–4 sentence voice readout in ${language} that states the condition, top prevention step, and exact fertilizer quantity so it sounds natural when read aloud by a voice assistant.`;

      const response = await ai.models.generateContent({
        model: TEXT_VISION_MODEL,
        contents: {
          parts: [
            { inlineData: { mimeType, data } },
            { text: prompt },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              cropName: { type: Type.STRING },
              healthStatus: {
                type: Type.STRING,
                description: 'Must be one of: Healthy, Mild Stress, Moderate Risk, Severe Risk',
              },
              conditionTitle: { type: Type.STRING },
              confidenceLabel: { type: Type.STRING },
              visualSymptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
              conditionExplanation: { type: Type.STRING },
              immediateActions: { type: Type.ARRAY, items: { type: Type.STRING } },
              preventionMeasures: { type: Type.ARRAY, items: { type: Type.STRING } },
              organicOption: { type: Type.STRING },
              chemicalOption: { type: Type.STRING },
              harvestReadiness: { type: Type.STRING },
              harvestAdvice: { type: Type.STRING },
              preHarvestSafetyDays: { type: Type.INTEGER },
              fertilizerSummary: { type: Type.STRING },
              fertilizerPlan: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    npkGrade: { type: Type.STRING },
                    ratePerUnit: { type: Type.STRING },
                    totalQuantityForField: { type: Type.STRING },
                    applicationMethod: { type: Type.STRING },
                    timing: { type: Type.STRING },
                    waterMixRatio: { type: Type.STRING },
                  },
                  required: [
                    'name',
                    'npkGrade',
                    'ratePerUnit',
                    'totalQuantityForField',
                    'applicationMethod',
                    'timing',
                    'waterMixRatio',
                  ],
                },
              },
              spokenSummary: { type: Type.STRING },
            },
            required: [
              'cropName',
              'healthStatus',
              'conditionTitle',
              'confidenceLabel',
              'visualSymptoms',
              'conditionExplanation',
              'immediateActions',
              'preventionMeasures',
              'organicOption',
              'chemicalOption',
              'harvestReadiness',
              'harvestAdvice',
              'preHarvestSafetyDays',
              'fertilizerSummary',
              'fertilizerPlan',
              'spokenSummary',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const statusRaw = String(parsed.healthStatus ?? 'Mild Stress');
      const healthStatus =
        statusRaw === 'Healthy' ||
        statusRaw === 'Mild Stress' ||
        statusRaw === 'Moderate Risk' ||
        statusRaw === 'Severe Risk'
          ? statusRaw
          : 'Mild Stress';

      res.json({
        cropName: parsed.cropName || 'Observed Crop',
        healthStatus,
        conditionTitle: parsed.conditionTitle || 'Field Inspection Complete',
        confidenceLabel: parsed.confidenceLabel || 'High visual clarity',
        visualSymptoms: Array.isArray(parsed.visualSymptoms) ? parsed.visualSymptoms : [],
        conditionExplanation: parsed.conditionExplanation || '',
        immediateActions: Array.isArray(parsed.immediateActions) ? parsed.immediateActions : [],
        preventionMeasures: Array.isArray(parsed.preventionMeasures) ? parsed.preventionMeasures : [],
        organicOption: parsed.organicOption || '',
        chemicalOption: parsed.chemicalOption || '',
        harvestReadiness: parsed.harvestReadiness || '',
        harvestAdvice: parsed.harvestAdvice || '',
        preHarvestSafetyDays:
          typeof parsed.preHarvestSafetyDays === 'number' ? parsed.preHarvestSafetyDays : 0,
        fertilizerSummary: parsed.fertilizerSummary || '',
        fertilizerPlan: Array.isArray(parsed.fertilizerPlan) ? parsed.fertilizerPlan : [],
        spokenSummary: parsed.spokenSummary || '',
        modelUsed: TEXT_VISION_MODEL,
        durationMs: Date.now() - started,
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 2. Voice Input Speech-to-Text Transcription (gemini-3.5-transcribe)
  app.post('/api/agri/transcribe', async (req: Request, res: Response) => {
    const started = Date.now();
    try {
      const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
      const mimeType =
        typeof req.body?.mimeType === 'string' && req.body.mimeType.trim()
          ? req.body.mimeType.trim()
          : 'audio/webm';
      const language =
        typeof req.body?.language === 'string' && req.body.language.trim()
          ? req.body.language.trim()
          : 'English';

      if (!audioBase64) {
        res.status(400).json({ error: 'Audio recording data is required for transcription.' });
        return;
      }

      const cleanBase64 = stripDataUrlPrefix(audioBase64).data;
      const ai = getAiClient();

      const response = await ai.models.generateContent({
        model: TRANSCRIBE_MODEL,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: `Transcribe the farmer's spoken audio accurately in its spoken language (expected: ${language}). Return ONLY the plain transcript text without labels or commentary.`,
            },
          ],
        },
      });

      const transcript = (response.text ?? '').trim();
      if (!transcript) {
        res.status(422).json({ error: 'Could not detect clear speech. Try speaking closer to the microphone.' });
        return;
      }

      res.json({
        transcript,
        modelUsed: TRANSCRIBE_MODEL,
        durationMs: Date.now() - started,
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 3. Conversational AI Farming & Harvesting Chatbot (gemini-4-hydrogen)
  app.post('/api/agri/chat', async (req: Request, res: Response) => {
    const started = Date.now();
    try {
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
      const language =
        typeof req.body?.language === 'string' && req.body.language.trim()
          ? req.body.language.trim()
          : 'English';
      const history = Array.isArray(req.body?.history)
        ? (req.body.history as Array<{ role: string; text: string }>).slice(-8)
        : [];
      const activeDiagnosisSummary =
        typeof req.body?.activeDiagnosisSummary === 'string'
          ? req.body.activeDiagnosisSummary.trim()
          : '';

      if (!message && !imageBase64) {
        res.status(400).json({ error: 'Please type, speak, or attach a crop photo.' });
        return;
      }

      const ai = getAiClient();
      const conversationText = history
        .map((m) => `${m.role === 'user' ? 'Farmer' : 'Agronomist'}: ${m.text}`)
        .join('\n');

      const systemInstruction = `You are FieldPulse, an expert Agricultural Advisor and Harvest Guide helping farmers with crop health, disease prevention, harvesting readiness, post-harvest storage, irrigation, and exact fertilizer quantities.
- Always respond in ${language}.
- Be practical, concrete, and structured: give exact fertilizer quantities (kg per acre/hectare, grams per liter for foliar spray), exact moisture targets for harvesting, and clear step-by-step prevention advice.
- Keep your reply clear and scannable (under 220 words unless a detailed table is requested). Avoid markdown clutter like excessive asterisks; use short headings and numbered steps.
- Always also provide a natural 2–3 sentence spokenSummary suitable for Text-to-Speech readout.`;

      const userParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (imageBase64) {
        const parsedImg = stripDataUrlPrefix(imageBase64);
        userParts.push({ inlineData: { mimeType: parsedImg.mimeType, data: parsedImg.data } });
      }
      userParts.push({
        text: [
          activeDiagnosisSummary ? `Recent Camera Scan Context:\n${activeDiagnosisSummary}\n` : '',
          conversationText ? `Recent Conversation:\n${conversationText}\n` : '',
          `Farmer's New Question: ${message || 'Please inspect this attached crop photo and advise on health, prevention, and fertilizer quantity.'}`,
        ]
          .filter(Boolean)
          .join('\n'),
      });

      const response = await ai.models.generateContent({
        model: TEXT_VISION_MODEL,
        contents: { parts: userParts },
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING, description: 'Clear structured farming guidance reply.' },
              spokenSummary: {
                type: Type.STRING,
                description: 'Natural 2-3 sentence spoken voice version of the answer.',
              },
            },
            required: ['reply', 'spokenSummary'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        reply?: string;
        spokenSummary?: string;
      };

      res.json({
        reply: parsed.reply || 'Please provide a few more details about your crop and field area.',
        spokenSummary: parsed.spokenSummary || parsed.reply || '',
        modelUsed: TEXT_VISION_MODEL,
        durationMs: Date.now() - started,
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 4. Voice Assistant Text-to-Speech (gemini-3.8-flash-lite-tts via v1beta ttsAi)
  app.post('/api/agri/tts', async (req: Request, res: Response) => {
    const started = Date.now();
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const voiceNameRaw = typeof req.body?.voiceName === 'string' ? req.body.voiceName : 'Kore';
      const voiceName = ALLOWED_VOICES.has(voiceNameRaw) ? voiceNameRaw : 'Kore';

      if (!text) {
        res.status(400).json({ error: 'Text is required for speech generation.' });
        return;
      }

      const ttsAi = getTtsClient();
      const clipped = text.slice(0, 900);

      const response = await ttsAi.models.generateContent({
        model: TTS_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: clipped,
                speechMetadata: {
                  style: 'Warm, clear, reassuring agricultural field advisor speaking at a steady pace',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'Voice synthesizer returned empty audio.' });
        return;
      }

      // Unary default for gemini-3.8-flash-lite-tts is a complete WAV file (audio/wav, 24kHz mono 16-bit)
      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voiceName,
        modelUsed: TTS_MODEL,
        durationMs: Date.now() - started,
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 5. Tailored AI Harvest & Nutrient Action Plan
  app.post('/api/agri/harvest-plan', async (req: Request, res: Response) => {
    try {
      const cropName = typeof req.body?.cropName === 'string' ? req.body.cropName.trim() : 'Wheat';
      const fieldArea = Math.max(0.1, Number(req.body?.fieldArea) || 2);
      const areaUnit = req.body?.areaUnit === 'hectare' ? 'hectare' : 'acre';
      const soilFertility = typeof req.body?.soilFertility === 'string' ? req.body.soilFertility : 'Medium';
      const ureaKg = Number(req.body?.ureaKg) || 0;
      const dapKg = Number(req.body?.dapKg) || 0;
      const mopKg = Number(req.body?.mopKg) || 0;
      const language =
        typeof req.body?.language === 'string' && req.body.language.trim()
          ? req.body.language.trim()
          : 'English';

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: TEXT_VISION_MODEL,
        contents: `Generate a concise, high-impact harvesting and fertilizer execution brief in ${language} for:
- Crop: ${cropName}
- Field Area: ${fieldArea} ${areaUnit}(s)
- Soil Fertility: ${soilFertility}
- Calculated Total Fertilizers: Urea ${ureaKg} kg, DAP ${dapKg} kg, MOP ${mopKg} kg.

Provide harvest window timing advice, nutrient application strategy using those exact kg quantities, a 4-item harvest readiness checklist, 3 post-harvest grain/produce loss prevention tips, and a 3-sentence spokenBrief for voice playback.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              harvestWindowAdvice: { type: Type.STRING },
              nutrientStrategy: { type: Type.STRING },
              keyChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
              lossPreventionTips: { type: Type.ARRAY, items: { type: Type.STRING } },
              spokenBrief: { type: Type.STRING },
            },
            required: [
              'harvestWindowAdvice',
              'nutrientStrategy',
              'keyChecklist',
              'lossPreventionTips',
              'spokenBrief',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      res.json({
        cropName,
        harvestWindowAdvice: parsed.harvestWindowAdvice || '',
        nutrientStrategy: parsed.nutrientStrategy || '',
        keyChecklist: Array.isArray(parsed.keyChecklist) ? parsed.keyChecklist : [],
        lossPreventionTips: Array.isArray(parsed.lossPreventionTips) ? parsed.lossPreventionTips : [],
        spokenBrief: parsed.spokenBrief || '',
        modelUsed: TEXT_VISION_MODEL,
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FieldPulse server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
