const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
require("node:fs").readFileSync(
  path.join(__dirname, ".env"),
  "utf8"
).split(/\r?\n/).forEach(line => {
  const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
  if (match && !process.env[match[1]]) {
    process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
});
const PUBLIC = path.join(ROOT, "public");
const PORT = Number(process.env.PORT || 3000);
const MAX_BODY = 22 * 1024 * 1024;

function send(res, status, data, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "X-Content-Type-Options": "nosniff" });
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", chunk => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("The upload is too large. Please use a file under 15 MB."));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch { reject(new Error("Invalid request. Please try again.")); }
    });
    req.on("error", reject);
  });
}

async function askGemini(parts) {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === "your_api_key_here") {
    const err = new Error("Add your Gemini API key to the .env file, then restart UNFOLD AI.");
    err.status = 503;
    throw err;
  }
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { temperature: 0.35, maxOutputTokens: 5000 }
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error?.message || `Gemini request failed (${response.status}).`;
    const err = new Error(message);
    err.status = response.status === 429 ? 429 : 502;
    throw err;
  }
  const answer = (payload.candidates?.[0]?.content?.parts || [])
    .map(part => part.text || "").join("\n").trim();
  if (!answer) throw new Error("The AI returned an empty answer. Please try again.");
  return answer;
}

const ANALYZE_PROMPT = `You are UNFOLD AI, a careful and friendly document understanding assistant.
Read the supplied content fully before explaining it. The content may be a photo, scanned page, PDF, notice, form, academic material, or pasted text.

Explain it in clear, simple language. Do not invent missing details. If text is blurry, unreadable, ambiguous, or absent, say so clearly. Distinguish what the document explicitly says from your interpretation. For important dates, amounts, eligibility, instructions, and requirements, preserve exact values and mention the relevant page/section when identifiable. Do not claim legal, financial, or official certainty.

Respond in this structure using Markdown:
## In one minute
A short plain-language overview (2-4 sentences).
## What it means
Explain the main idea in simple words.
## Important points
Bullets with the most useful details.
## What should I pay attention to?
Deadlines, conditions, amounts, documents, warnings, or actions. If none are present, say so.
## Difficult words, made easy
Explain up to 5 important terms, if applicable.
## What is unclear?
List missing, unreadable, or uncertain information. If everything is clear, say that.
Use friendly, concise language. Default to English unless the user asks for Hindi or Marathi.`;

async function handleApi(req, res, pathname) {
  const body = await readBody(req);
  if (pathname === "/api/analyze") {
    const { text, file, language = "English" } = body;
    const parts = [{ text: `${ANALYZE_PROMPT}\n\nExplain in: ${language}.\n\nUser's pasted text (if any):\n${(text || "").slice(0, 60000)}` }];
    if (file?.data && file?.mimeType) {
      const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
      if (!allowed.includes(file.mimeType)) {
        return send(res, 400, { error: "Please upload a PDF, JPG, PNG or WEBP file." });
      }
      if (file.data.length > 20 * 1024 * 1024) {
        return send(res, 400, { error: "This file is too large. Please use a file under 15 MB." });
      }
      parts.push({ inlineData: { mimeType: file.mimeType, data: file.data } });
    }
    if (!text?.trim() && !file?.data) {
      return send(res, 400, { error: "Add some text or upload a document first." });
    }
    const answer = await askGemini(parts);
    return send(res, 200, { answer });
  }
  if (pathname === "/api/chat") {
    const { question, context, language = "English" } = body;
    if (!question?.trim() || !context?.trim()) {
      return send(res, 400, { error: "Please enter a question about your document." });
    }
    const answer = await askGemini([{
      text: `You are UNFOLD AI, a helpful assistant. Answer the user's question using only the document explanation/context below. If the answer is not supported by the context, say that clearly and do not guess. Use simple ${language}. Be concise. When useful, point to the page/section mentioned in the context.\n\nDOCUMENT CONTEXT:\n${context.slice(0, 45000)}\n\nUSER QUESTION:\n${question.slice(0, 3000)}`
    }]);
    return send(res, 200, { answer });
  }
  return send(res, 404, { error: "API route not found." });
}

const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, `http://${req.headers.host || "localhost"}`).pathname;
  if (pathname.startsWith("/api/") && req.method === "POST") {
    try { await handleApi(req, res, pathname); }
    catch (error) {
      if (!res.headersSent) send(res, error.status || 500, { error: error.message || "Something went wrong." });
    }
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "Method not allowed." });
  const requested = pathname === "/" ? "index.html" : decodeURIComponent(pathname).replace(/^\/+/, "");
  const full = path.resolve(PUBLIC, requested);
  if (!full.startsWith(PUBLIC + path.sep) && full !== path.join(PUBLIC, "index.html")) return send(res, 403, "Forbidden", "text/plain");
  fs.readFile(full, (error, data) => {
    if (error) return send(res, 404, "Not found", "text/plain; charset=utf-8");
    const ext = path.extname(full);
    const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml" };
    send(res, 200, data, types[ext] || "application/octet-stream");
  });
});

server.listen(PORT, () => {
  console.log(`\n  UNFOLD AI is ready at http://localhost:${PORT}\n`);
  if (!process.env.GEMINI_API_KEY) console.log("  Add GEMINI_API_KEY to .env to enable AI analysis.\n");
});
