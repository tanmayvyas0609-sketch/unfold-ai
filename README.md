# UNFOLD AI

A ready-to-run starter for an AI document understanding website. It accepts pasted text, photos and PDFs, then asks Gemini to explain the content in plain language and answer follow-up questions.

## Requirements
- Node.js 18 or newer
- A Gemini API key

## Run on Windows (VS Code terminal)

1. Extract the ZIP.
2. Open the `unfold-ai` folder in VS Code.
3. Open **Terminal → New Terminal**.
4. Check Node.js:
   ```powershell
   node -v
   ```
5. Create your environment file:
   ```powershell
   Copy-Item .env.example .env
   ```
6. Open `.env` and replace `your_api_key_here` with your Gemini API key.
7. Start the website:
   ```powershell
   npm.cmd start
   ```
8. Open this address in Chrome:
   `http://localhost:3000`

No `npm install` is needed. The server uses Node.js built-in modules only.

## Get your API key
Create a key in Google AI Studio: https://aistudio.google.com/app/apikey

Keep the key private. Do not paste it into `public/app.js`, HTML, screenshots, or public repositories. It belongs only in the root `.env` file.

## Configure the model
The default model is `gemini-3.8-flash`. If your API key/account does not have access to that model, change `GEMINI_MODEL` in `.env` to a model currently available in your AI Studio account.

## Current features
- Responsive dark premium interface with light-mode toggle
- Upload PDF, JPG, PNG and WEBP (up to 15 MB)
- Paste text directly
- English, Hindi and Marathi explanation preference
- Structured plain-language document explanation
- Follow-up Q&A grounded in the generated explanation
- Copy explanation and start a new document

## Notes and limitations
- This is a local development starter, not a deployed public website.
- The initial version sends the uploaded file to Gemini for analysis. Do not upload private, sensitive or confidential documents.
- AI can make mistakes. Verify official deadlines, eligibility, money amounts and legal/medical decisions against the original issuing source.
- For long PDFs, the model may need more time or may not capture every detail. Later iterations can add page-by-page processing, citations and document history.
- The browser sends file contents to your local backend; the backend sends them to Google's Gemini API for processing.
