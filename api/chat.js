
async function askGemini(prompt) {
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
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 3000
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
    throw new Error("The AI returned an empty answer.");
  }

  return answer;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const {
      question,
      context,
      language = "English"
    } = req.body || {};

    if (!question?.trim() || !context?.trim()) {
      return res.status(400).json({
        error: "Please enter a question about your document."
      });
    }

    const prompt = `You are UNFOLD AI, a helpful assistant.

Answer the user's question using only the document explanation/context below.

If the answer is not supported by the context, say that clearly and do not guess.

Use simple ${language}. Be concise. When useful, point to the page/section mentioned in the context.

DOCUMENT CONTEXT:
${context.slice(0, 45000)}

USER QUESTION:
${question.slice(0, 3000)}`;

    const answer = await askGemini(prompt);

    return res.status(200).json({ answer });

  } catch (error) {
    console.error("Chat API error:", error.message);

    return res.status(500).json({
      error: error.message || "Something went wrong."
    });
  }
}
