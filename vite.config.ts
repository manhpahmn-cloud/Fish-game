import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import type {IncomingMessage, ServerResponse} from 'http';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > 32768) {
        reject(new Error('Body too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function attachAquariumApiMiddleware(middlewares: {
  use: (
    path: string,
    handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void,
  ) => void;
}): void {
  middlewares.use('/api/ai/', async (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }

    const url = req.url || '';
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      sendJson(res, 200, {fallback: true, reason: 'missing_api_key'});
      return;
    }

    try {
      const body = await readJsonBody(req);
      const {GoogleGenAI} = await import('@google/genai');
      const ai = new GoogleGenAI({apiKey});

      if (url.startsWith('/design-fish')) {
        const promptText = String(body.prompt || '').trim().slice(0, 300);
        const sysPrompt =
          'Bạn là nghệ sĩ thiết kế sinh vật biển cho game thủy cung 2D. Trả về DUY NHẤT một JSON object hợp lệ (không markdown) với các trường: ' +
          'name (tên cá tiếng Việt ngắn 2-4 từ), subtitle (mô tả 5-9 từ), ' +
          'baseTemplate (chọn 1 trong: "betta_halfmoon","koi_kohaku","angelfish_altum","arowana_red","ranchu_goldfish","leafy_seadragon","moonlight_manta"), ' +
          'palette: { primary (hex), secondary (hex), accent (hex), fin (rgba hoặc hex), glow (hex) }, ' +
          'lenMult (số từ 1.7 đến 3.0), tailSize (số từ 0.45 đến 0.85), glowIntensity (số từ 0.35 đến 1.0), ' +
          'backstory (câu chuyện ngắn dễ thương bằng tiếng Việt tối đa 25 từ).';

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: `${sysPrompt}\nYêu cầu người chơi: "${promptText}"`,
          config: {responseMimeType: 'application/json'},
        });
        const text = (response.text || '').trim();
        const parsed = JSON.parse(text);
        sendJson(res, 200, {spec: parsed, source: 'gemini'});
        return;
      }

      if (url.startsWith('/chat')) {
        const question = String(body.question || '').trim().slice(0, 300);
        const tankSummary = String(body.tankSummary || '').slice(0, 1200);
        const focusFish = body.focusFish as Record<string, unknown> | undefined;

        const instruction = focusFish
          ? `Hãy nhập vai chú cá "${String(focusFish.name || 'Cá Nhỏ')}" (loài ${String(focusFish.speciesName || 'cá cảnh')}, vui vẻ ${String(focusFish.happiness || 85)}%, sắc màu ${String(focusFish.vibrancy || 80)}%) nói một câu "tiếng lòng" hài hước, đáng yêu bằng tiếng Việt (tối đa 220 ký tự). Bối cảnh bể: ${tankSummary}`
          : `Bạn là Trợ lý Thủy Cung thông minh và dí dỏm. Trả lời bằng tiếng Việt ngắn gọn, hữu ích (tối đa 260 ký tự) dựa trên trạng thái bể hiện tại: ${tankSummary}`;

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: `${instruction}\nCâu hỏi: "${question}"`,
        });
        const reply = (response.text || '').trim();
        if (!reply) {
          sendJson(res, 200, {fallback: true});
          return;
        }
        sendJson(res, 200, {reply, source: 'gemini'});
        return;
      }

      sendJson(res, 404, {error: 'Unknown AI route'});
    } catch (err) {
      sendJson(res, 200, {fallback: true, error: String(err)});
    }
  });
}

function geminiAquariumApiPlugin(): Plugin {
  return {
    name: 'gemini-aquarium-api',
    configureServer(server) {
      attachAquariumApiMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachAquariumApiMiddleware(server.middlewares);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      geminiAquariumApiPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
