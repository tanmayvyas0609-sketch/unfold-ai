
const ANALYZE_PROMPT = `You are UNFOLD AI, a careful and friendly document understanding assistant.

Read the supplied content fully before explaining it. The content may be a photo, scanned page, PDF, notice, form, academic material, or pasted text.

Explain it in clear, simple language. Do not invent missing details. If text is blurry, unreadable, ambiguous, or absent, say so clearly. Distinguish what the document explicitly says from your interpretation. Preserve exact dates, amounts, eligibility, instructions and requirements.

Respond using this Markdown structure:

## In one minute
A short plain-language overview.

## What it means
Explain the main idea in simple words.

## Important points
Bullets with useful details.

## What should I pay attention to?
Deadlines, conditions, amounts, documents, warnings or actions.

## Difficult words, made easy
Explain up to 5 important terms.

## What is unclear?
List missing, unreadable or uncertain information.

Use friendly, concise language.`;

async function askGemini(parts) {
  const key = process.env.GEMINI_API_KEY;

  if (!key) {
    throw new Error("Gemini API key is missing in Vercel Environment Variables.");
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 5000
      }
    })
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      payload?.error?.message || `Gemini request failed (${response.status}).`
    );
  }

  const answer = (payload.candidates?.[0]?.content?.parts || [])
    .map(part => part.text || "")
    .join("\n")
    .trim();

  if (!answer) {
    throw new Error("The AI returned an empty answer. Please try again.");
  }

  return answer;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const { text, file, language = "English" } = req.body || {};

    if (!text?.trim() && !file?.data) {
      return res.status(400).json({
        error: "Add some text or upload a document first."
      });
    }

    const parts = [{
      text: `${ANALYZE_PROMPT}

Explain in: ${language}.

User's pasted text:
${(text || "").slice(0, 60000)}`
    }];

    if (file?.data && file?.mimeType) {
      const allowed = [
        "application/pdf",
        "image/jpeg",
        "image/png",
        "image/webp"
      ];

      if (!allowed.includes(file.mimeType)) {
        return res.status(400).json({
          error: "Please upload a PDF, JPG, PNG or WEBP file."
        });
      }

      parts.push({
        inlineData: {
          mimeType: file.mimeType,
          data: file.data
        }
      });
    }

    const answer = await askGemini(parts);

    return res.status(200).json({ answer });

  } catch (error) {
    console.error("Analyze API error:", error.message);

    return res.status(500).json({
      error: error.message || "Something went wrong."
    });
  }
}
