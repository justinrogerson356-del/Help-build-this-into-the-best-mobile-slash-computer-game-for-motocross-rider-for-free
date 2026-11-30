import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface EngineerAnalyzeBody {
  brandName?: string;
  engineClass?: string;
  trackName?: string;
  soilType?: string;
  weather?: string;
  forkSpringRate?: number;
  shockSpringRate?: number;
  reboundDamping?: number;
  compressionDamping?: number;
  sprocketRatio?: number;
  tireCompound?: string;
  riderIssue?: string;
  telemetrySummary?: {
    topSpeedKmh?: number;
    avgLapMs?: number;
    bottomOutCount?: number;
    wheelSpinRatio?: number;
    crashCount?: number;
  };
}

app.post('/api/engineer/analyze', async (req, res) => {
  try {
    const body = (req.body ?? {}) as EngineerAnalyzeBody;
    const ai = getGeminiClient();

    const prompt = [
      `Analyze this motocross bike setup and track telemetry for a rider:`,
      `Motorcycle: ${body.brandName ?? 'Factory 450'} (${body.engineClass ?? '450cc_4t'})`,
      `Track: ${body.trackName ?? 'RedBud MX'} | Surface: ${body.soilType ?? 'loam'} | Weather: ${body.weather ?? 'clear'}`,
      `Current Setup: Fork Spring ${body.forkSpringRate ?? 1.0}x, Shock Spring ${body.shockSpringRate ?? 1.0}x, Rebound ${body.reboundDamping ?? 1.0}x, Compression ${body.compressionDamping ?? 1.0}x, Final Drive Ratio ${body.sprocketRatio ?? 1.0}x, Tire Compound ${body.tireCompound ?? 'intermediate_loam'}`,
      `Telemetry: Top Speed ${body.telemetrySummary?.topSpeedKmh ?? 0} km/h, Bottom-outs: ${body.telemetrySummary?.bottomOutCount ?? 0}, Wheel Spin: ${Math.round((body.telemetrySummary?.wheelSpinRatio ?? 0) * 100)}%, Crashes: ${body.telemetrySummary?.crashCount ?? 0}`,
      `Rider Feedback: "${body.riderIssue ?? 'General race pace optimization for ruts and big jumps.'}"`,
      `Provide exact, actionable motocross suspension clicker, spring, tire, and gearing recommendations in concise structured JSON with keys: diagnosis (string), recommendedSetup ({ forkSpringRate: number, shockSpringRate: number, reboundDamping: number, compressionDamping: number, sprocketRatio: number, tireCompound: string }), ridingTip (string). Keep numbers within valid ranges: springs 0.5-2.5, damping 0.3-2.5, sprocketRatio 0.7-1.4, tireCompound in ['soft_sand','intermediate_loam','hardpack'].`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a championship factory motocross suspension and race engineer (WP/KYB/Showa specialist). Output crisp, accurate mechanical setup JSON.',
        responseMimeType: 'application/json',
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.HIGH,
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty response from AI Race Engineer.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to analyze setup.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

app.post('/api/track/briefing', async (req, res) => {
  try {
    const { trackName, location, soilType, weather, engineClass } = (req.body ?? {}) as Record<string, string>;
    const ai = getGeminiClient();

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Give a 3-sentence pro motocross track briefing for ${trackName ?? 'RedBud MX'} (${location ?? 'USA'}), surface ${soilType ?? 'loam'}, weather ${weather ?? 'clear'}, riding a ${engineClass ?? '450cc 4-stroke'}. Focus on line choice, rut traction, and jump throttle control.`,
      config: {
        systemInstruction: 'You are a veteran motocross track coach. Keep briefings punchy, technical, and under 70 words.',
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
      },
    });

    res.json({ briefing: (response.text ?? '').trim() });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate track briefing.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`APEX MX server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
