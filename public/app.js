const $ = (id) => document.getElementById(id);
let activeTab = "upload";
let selectedFile = null;
let currentAnswer = "";

function showError(message) {
  $("errorMessage").textContent = message;
  $("errorMessage").classList.remove("hidden");
}
function clearError() {
  $("errorMessage").textContent = "";
  $("errorMessage").classList.add("hidden");
}
function setTab(tab) {
  activeTab = tab;
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  $("uploadPanel").classList.toggle("hidden", tab !== "upload");
  $("pastePanel").classList.toggle("hidden", tab !== "paste");
  clearError();
}
document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));
$("browseBtn").addEventListener("click", (e) => { e.stopPropagation(); $("fileInput").click(); });
$("dropzone").addEventListener("click", () => $("fileInput").click());
$("dropzone").addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") $("fileInput").click(); });
$("fileInput").addEventListener("change", e => acceptFile(e.target.files[0]));
["dragenter","dragover"].forEach(type => $("dropzone").addEventListener(type, e => { e.preventDefault(); $("dropzone").classList.add("dragover"); }));
["dragleave","drop"].forEach(type => $("dropzone").addEventListener(type, e => { e.preventDefault(); $("dropzone").classList.remove("dragover"); }));
$("dropzone").addEventListener("drop", e => acceptFile(e.dataTransfer.files[0]));
function acceptFile(file) {
  if (!file) return;
  clearError();
  const allowed = ["application/pdf","image/jpeg","image/png","image/webp"];
  if (!allowed.includes(file.type)) return showError("That file type isn't supported. Choose a PDF, JPG, PNG or WEBP.");
  if (file.size > 15 * 1024 * 1024) return showError("This file is over 15 MB. Please choose a smaller file.");
  selectedFile = file;
  $("dropzone").classList.add("hidden");
  $("selectedFile").classList.remove("hidden");
  $("fileName").textContent = file.name;
  $("fileSize").textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB · Ready to understand`;
}
$("removeFile").addEventListener("click", () => {
  selectedFile = null; $("fileInput").value = "";
  $("selectedFile").classList.add("hidden"); $("dropzone").classList.remove("hidden");
});
$("textInput").addEventListener("input", () => $("charCount").textContent = `${$("textInput").value.length.toLocaleString()} characters`);

function fileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(new Error("Couldn't read that file. Please try again."));
    reader.readAsDataURL(file);
  });
}
function renderMarkdown(source) {
  // Small safe Markdown renderer: HTML is escaped before basic formatting is applied.
  let s = source.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  s = s.replace(/^### (.*)$/gm,"<h3>$1</h3>").replace(/^## (.*)$/gm,"<h2>$1</h2>").replace(/^# (.*)$/gm,"<h2>$1</h2>");
  s = s.replace(/\*\*(.*?)\*\*/g,"<strong>$1</strong>").replace(/\*(.*?)\*/g,"<em>$1</em>");
  s = s.replace(/`([^`]+)`/g,"<strong>$1</strong>");
  s = s.replace(/^\s*[-•] (.*)$/gm,"<li>$1</li>");
  s = s.replace(/(?:<li>.*<\/li>\n?)+/gs, m => `<ul>${m}</ul>`);
  return s.split(/\n{2,}/).map(block => {
    const t = block.trim();
    if (!t) return "";
    if (/^<(h2|h3|ul)/.test(t)) return t;
    return `<p>${t.replace(/\n/g,"<br>")}</p>`;
  }).join("");
}
async function postJSON(url, data) {
  const response = await fetch(url, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Something went wrong. Please try again.");
  return result;
}
$("understandBtn").addEventListener("click", async () => {
  clearError();
  const pasted = $("textInput").value.trim();
  if (activeTab === "upload" && !selectedFile) return showError("Choose a file first, or switch to Paste text.");
  if (activeTab === "paste" && !pasted) return showError("Paste some text first so I have something to understand.");
  const btn = $("understandBtn");
  btn.disabled = true; btn.innerHTML = '<span class="spinner">✧</span> Understanding...';
  try {
    const payload = { text: activeTab === "paste" ? pasted : "", language: $("language").value };
    if (activeTab === "upload" && selectedFile) {
      payload.file = { name:selectedFile.name, mimeType:selectedFile.type, data:await fileAsBase64(selectedFile) };
    }
    const result = await postJSON("/api/analyze", payload);
    currentAnswer = result.answer;
    $("answerContent").innerHTML = renderMarkdown(result.answer);
    $("sourceName").textContent = activeTab === "upload" ? selectedFile.name : "Pasted text";
    $("resultSection").classList.remove("hidden");
    $("chatMessages").innerHTML = "";
    $("resultSection").scrollIntoView({behavior:"smooth",block:"start"});
  } catch (err) { showError(err.message); }
  finally { btn.disabled = false; btn.innerHTML = '<span>✦</span> Understand this <span class="arrow">→</span>'; }
});
$("copyBtn").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(currentAnswer); $("copyBtn").textContent = "Copied ✓"; setTimeout(() => $("copyBtn").textContent = "Copy text", 1600); }
  catch { $("copyBtn").textContent = "Select text to copy"; }
});
$("newBtn").addEventListener("click", () => {
  selectedFile = null; $("fileInput").value = ""; $("textInput").value = ""; $("charCount").textContent = "0 characters";
  $("selectedFile").classList.add("hidden"); $("dropzone").classList.remove("hidden");
  $("resultSection").classList.add("hidden"); $("home").scrollIntoView({behavior:"smooth"}); setTab("upload");
});
async function sendQuestion(question) {
  if (!question.trim() || !currentAnswer) return;
  const messages = $("chatMessages");
  const user = document.createElement("div"); user.className = "chat-message user"; user.textContent = question; messages.appendChild(user);
  $("questionInput").value = "";
  const loading = document.createElement("div"); loading.className = "chat-message ai"; loading.textContent = "Thinking through your question…"; messages.appendChild(loading);
  try {
    const result = await postJSON("/api/chat", { question, context:currentAnswer, language:$("language").value });
    loading.textContent = result.answer;
  } catch (err) { loading.textContent = err.message; }
  messages.scrollIntoView({behavior:"smooth",block:"nearest"});
}
$("askForm").addEventListener("submit", e => { e.preventDefault(); sendQuestion($("questionInput").value); });
document.querySelectorAll(".suggestion").forEach(btn => btn.addEventListener("click", () => sendQuestion(btn.textContent)));
$("themeToggle").addEventListener("click", () => document.body.classList.toggle("light"));
