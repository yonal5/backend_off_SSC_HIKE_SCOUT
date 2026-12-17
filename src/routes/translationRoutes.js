import { Router } from "express";
import rateLimit from "express-rate-limit";
import { protect } from "../middleware/auth.js";

const router = Router();
const allowed = value => typeof value === "string" && value.trim().length >= 2 &&
  value.length <= 1500 && /[a-z]/i.test(value) && !/[\u0D80-\u0DFF]/.test(value) &&
  !/(?:https?:\/\/|www\.|\b\S+@\S+|\b[\da-f]{24,}\b|\b[A-Za-z0-9_-]{24,}\b|\+?\d[\d\s().-]{7,}\d|(?:bearer|password|secret|token)\s*[:=])/i.test(value) &&
  !/^[/#\\]/.test(value.trim());

const limiter = rateLimit({
  windowMs: 60_000, limit: 30,
  standardHeaders: true, legacyHeaders: false,
  message: { message: "Translation request limit reached." }
});

let day = "", used = 0, concurrent = 0;
function dailyBudget(chars) {
  const today = new Date().toISOString().slice(0, 10);
  if (day !== today) { day = today; used = 0; }
  const setting = Number(process.env.TRANSLATOR_DAILY_CHAR_LIMIT || 50000);
  const limit = Number.isSafeInteger(setting) && setting > 0 ? Math.min(setting, 500000) : 50000;
  if (used + chars > limit) return false;
  used += chars;
  return true;
}

router.post("/", limiter, protect, async (req, res) => {
  res.set("Cache-Control", "no-store");
  // Require explicit school/system-owner approval before allowing arbitrary
  // rendered content to be forwarded to a third-party translator.
  if (process.env.TRANSLATOR_ALLOW_RECORDS !== "true") {
    return res.status(503).json({ message: "Online translation has not been enabled by the system owner." });
  }
  const key = process.env.AZURE_TRANSLATOR_KEY;
  if (!key) return res.status(503).json({ message: "Online translation is not configured." });
  const texts = req.body?.texts;
  if (!Array.isArray(texts) || texts.length < 1 || texts.length > 32 ||
      !texts.every(allowed)) {
    return res.status(400).json({ message: "Invalid translation request." });
  }
  const chars = texts.reduce((n,t) => n + t.length, 0);
  if (chars > 3500) return res.status(400).json({ message: "Translation batch too large." });
  if (concurrent >= 4 || !dailyBudget(chars)) return res.status(429).json({ message: "Translation budget reached. Try again later." });
  concurrent++;
  try {
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Ocp-Apim-Subscription-Key": key
    };
    if (process.env.AZURE_TRANSLATOR_REGION) headers["Ocp-Apim-Subscription-Region"] = process.env.AZURE_TRANSLATOR_REGION;
    const upstream = await fetch("https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=en&to=si&textType=plain", {
      method: "POST", headers,
      body: JSON.stringify(texts.map(Text => ({ Text }))),
      signal: AbortSignal.timeout(12000)
    });
    if (!upstream.ok) return res.status(upstream.status === 429 ? 429 : 502).json({ message: "Translation provider unavailable." });
    const result = await upstream.json();
    const translations = Array.isArray(result) ? result.map(item => item?.translations?.[0]?.text) : [];
    if (translations.length !== texts.length || translations.some(t => typeof t !== "string")) return res.status(502).json({ message: "Invalid translation provider response." });
    return res.json({ translations });
  } catch {
    // Never log text, request headers, credentials, or provider response.
    return res.status(502).json({ message: "Online translation temporarily unavailable." });
  } finally {
    concurrent--;
  }
});
export default router;
