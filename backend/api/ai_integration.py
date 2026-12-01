import json
import google.generativeai as genai
from config import Config

genai.configure(api_key=Config.GEMINI_API_KEY)
model = genai.GenerativeModel(Config.AI_MODEL)


def analyze_compliance(sections: dict, summary: dict) -> dict:
    if not Config.GEMINI_API_KEY:
        message = "Gemini API key is not configured. Add GEMINI_API_KEY to .env and restart the server."
        print(f"[AI ERROR] {message}")
        return {
            "items": [],
            "summary": message,
            "raw": message,
            "error": message
        }

    prompt = _build_prompt(sections, summary)
    try:
        response = model.generate_content(prompt)
        return _parse_response(response.text)
    except Exception as e:
        error_text = str(e)
        summary = _friendly_error(type(e).__name__, error_text)
        print(f"[AI ERROR] {type(e).__name__}: {error_text}")
        return {
            "items":   [],
            "summary": summary,
            "raw":     error_text,
            "error":   error_text
        }


def _friendly_error(error_type: str, error_text: str) -> str:
    """Turn common Gemini failures into a message users can act on."""
    lowered = f"{error_type} {error_text}".lower()
    if "quota" in lowered or "resourceexhausted" in lowered or "429" in lowered:
        return "Gemini quota exceeded for this API key. Check billing or wait for the quota to reset."
    if "api key" in lowered or "permission" in lowered or "401" in lowered or "403" in lowered:
        return "Gemini authentication failed. Check GEMINI_API_KEY in .env and restart the server."
    if "model" in lowered and ("not found" in lowered or "invalid" in lowered):
        return f"Gemini model '{Config.AI_MODEL}' is unavailable. Choose a valid model in .env."
    return "AI unavailable. Check the server log and try again."


def _build_prompt(sections: dict, summary: dict) -> str:
    return f"""You are a system compliance checker. Analyze the following Linux system output and check compliance for each item below.

## System Output

### OS / Kernel (uname -a)
{sections.get("uname", "Not provided")}

### CPU (lscpu)
{sections.get("lscpu", "Not provided")}

### Memory (free -h)
{sections.get("memory", "Not provided")}

### Disk (df -h)
{sections.get("disk", "Not provided")}

### Network (ip addr)
{sections.get("ip", "Not provided")}

### Uptime
{sections.get("uptime", "Not provided")}

## Compliance Rules
1. OS: Is the Linux kernel version 4.10 or above?
2. OS: Is the OS a recognized stable release (Debian, Ubuntu, Raspberry Pi OS)?
3. CPU: Is the CPU architecture 64-bit (aarch64 or x86_64)?
4. CPU: Is the CPU load average below 80% capacity?
5. Memory: Is total RAM 1GB or above?
6. Memory: Is used memory below 90% of total?
7. Disk: Is the root partition size 8GB or above?
8. Disk: Is disk usage below 80% of total capacity?
9. Network: Does the system have a valid non-loopback IP address?
10. Uptime: Has the system been running for more than 1 minute (stable boot)?

## Instructions
Return ONLY a valid JSON object. No explanation, no markdown, no code fences.

{{
  "items": [
    {{
      "category": "OS",
      "label": "Kernel version 4.10 or above",
      "value": "<actual value found>",
      "compliant": 1,
      "suggestion": ""
    }}
  ],
  "summary": "<2-3 sentence plain-language summary>"
}}

Rules:
- compliant must be 1 or 0 only
- suggestion must be "" when compliant is 1
- suggestion must be specific and actionable when compliant is 0
- value must be the actual value from the output
- Return all 10 items in order
"""


def _parse_response(raw: str) -> dict:
    try:
        clean = raw.strip()
        if "```" in clean:
            clean = clean.split("```")[1]
            if clean.startswith("json"):
                clean = clean[4:]
        clean = clean.strip()
        data = json.loads(clean)
        return {
            "items":   data.get("items", []),
            "summary": data.get("summary", "No summary available."),
            "raw":     raw
        }
    except Exception as e:
        return {
            "items":   [],
            "summary": "AI response could not be parsed. Please try again.",
            "raw":     raw,
            "error":   str(e)
        }
