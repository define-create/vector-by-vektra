# Voice, text message and photo entry of Match results

Research for GitHub issue #6: *"Can voice, text message, or a photo of a score sheet become Match results reliably, and at what cost?"*

- **Researched:** 2026-12-05. Prices and platform support change often, so re-check the linked pages before you build.
- **Sources:** official docs and pricing pages wherever possible. Every claim links to its source. **[unverified]** marks a claim that no primary source confirms: my own estimate, a search-result summary I could not open, or a secondary source.
- **Example names** (Anna, Bob, Carl, Dee) are made up. This document contains no club data.

---

## TL;DR

- **Parsing is the easy, cheap part.** One Claude Haiku 5.5 call with the club roster in the prompt and a JSON schema costs about **$0.001 per Match**. Structured outputs make the response always schema-valid JSON. The hard part is getting the names right, and the app can make that reliable by matching names against the roster and always showing a confirmation step.
- **Voice:** the Web Speech API works in Safari on iOS and Chrome on Android, but **not in iOS web apps added to the Home Screen** (the installed PWA). The simplest voice path for this PWA is a text box that people fill with the **keyboard's own dictation microphone**. It costs nothing and needs no new browser API. Server-side speech-to-text costs about $0.001 per 15-second clip if it is ever needed.
- **Photo:** vision models read modern handwriting well. On messy, real-world handwriting the best model scores 72% against 77% for humans, and most model errors come from guessing what is *plausible* rather than reading what is *written*. Photos work as a **draft that a person must confirm**, at about $0.002 (Haiku 5.5) to $0.03 (Sonnet 5.5) per photo.
- **SMS** (Twilio) works but has the most overhead: carrier registration (A2P 10DLC or toll-free verification), fixed monthly fees, about $0.02–0.03 per Match round trip, and no confirmation UI. It also needs phone numbers linked to Users, which the schema doesn't have. **Telegram** is free. **WhatsApp** is effectively free at club volume but needs a Meta business setup.
- **Most viable:** a "Quick entry" free-text box (typed or dictated) that pre-fills the existing Enter Match form, optionally followed by photo entry later. Details are in the last section.

---

## 1. Speech-to-text in a mobile web app

### 1.1 Web Speech API (`SpeechRecognition`) in the browser

| Platform | Support | Source |
|---|---|---|
| Safari on iOS | Partial support from iOS 14.5 to 27.2. Not supported in 3.2–14.4. | [caniuse: speech-recognition](https://caniuse.com/speech-recognition) |
| Chrome for Android | Partial support | [caniuse](https://caniuse.com/speech-recognition) |
| Firefox | Disabled by default | [caniuse](https://caniuse.com/speech-recognition) |
| Overall | "Limited availability", not Baseline: "it does not work in some of the most widely-used browsers" | [MDN: SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) |

**The blocker for this PWA:** WebKit has said that `SpeechRecognition` is **not available in SFSafariViewController or in web apps added to the Home Screen**. The bug is closed as RESOLVED LATER with no fix. Users asked for updates through 2025 and got no answer ([WebKit bug 225298](https://bugs.webkit.org/show_bug.cgi?id=225298)). An Apple Developer Forums thread describes the same thing for a PWA: the voice button works in Safari but not after the app is added to the Home Screen ([Apple Developer Forums 748048](https://developer.apple.com/forums/thread/748048)). Feature detection can't be trusted either: a WebKit bug report says that in WKWebView, `webkitSpeechRecognition` exists on `window` but never works **[unverified: seen only in a search-result summary; I couldn't identify or open the exact bug]**. Whether this changed in the newest iOS release is **[unverified]**, so test on a current device before relying on it.

**Other caveats:**

- On some browsers the audio goes to a server, so "recognition won't work offline unless you require on-device recognition using `processLocally`" ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)). On-device recognition needs a one-time language-pack download ([MDN: Using the Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API)).
- **Name accuracy:** MDN says recognition often fails on "proper nouns, uncommon phrases, or words that sound similar to other words". It describes *contextual biasing* (`SpeechRecognitionPhrase` with a `boost` from 0.0 to 10.0) as the fix ([MDN guide](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API)). Chrome's Intent to Ship for contextual biasing targeted **desktop** Chrome 140 on Windows, Mac and Linux ([blink-dev Intent to Ship](https://groups.google.com/a/chromium.org/g/blink-dev/c/FAoeEf5hcTg)). Support on Android Chrome or iOS Safari is **[unverified]**. Assume you can't bias toward the roster on phones.
- No primary source gives a word error rate for the Web Speech API on personal names **[unverified]**. Expect short Anglo names to mostly come through and unusual names to come back misspelled or as similar-sounding words. Roster matching after recognition (section 2) absorbs most of this.

**OS keyboard dictation, a better fit.** Any text field already gets a microphone from the phone's keyboard. On iPhone, the Dictate button on the onscreen keyboard works in any text field ([Apple: Dictate text on iPhone](https://support.apple.com/guide/iphone/dictate-text-iph2c0651d2/ios)). On Android, Gboard has the same button ([Gboard Help: Type with your voice](https://support.google.com/gboard/answer/2781851)). This works in a Home Screen PWA because it is the keyboard, not a web API. It costs nothing and needs no code beyond a text box. The downside is that the app can't add roster hints, so name correction has to happen in the parsing step.

### 1.2 Recording in the browser and transcribing on the server

`MediaRecorder` is supported in Safari on iOS from 14.5 and in Chrome for Android ([caniuse: mediarecorder](https://caniuse.com/mediarecorder)). The app can record a clip, upload it to a Vercel route, and transcribe it there. Whether `MediaRecorder` and `getUserMedia` work in an iOS Home Screen PWA is **[unverified]**; test it.

| Service | Price | Name / vocabulary hints | Source |
|---|---|---|---|
| OpenAI `gpt-transcribe` (recommended model) | ~$0.0045/min | `prompt`, `keywords` and `languages` parameters; a prompt "improve[s] recognition of names, acronyms…" | [OpenAI pricing](https://developers.openai.com/api/docs/pricing), [Speech-to-text guide](https://developers.openai.com/api/docs/guides/speech-to-text) |
| OpenAI `gpt-4o-mini-transcribe` / `gpt-4o-transcribe` / Whisper | $0.003 / $0.006 / $0.006 per min | Whisper prompt is limited to 224 tokens. **All three are deprecated, with shutdown on 2027-02-26.** | [OpenAI pricing](https://developers.openai.com/api/docs/pricing), [guide](https://developers.openai.com/api/docs/guides/speech-to-text) |
| Deepgram Nova-3 (pre-recorded, monolingual) | $0.0043/min, plus $0.0013/min for Keyterm Prompting. $200 free credit. | Keyterm prompting covers up to 100 terms and 500 tokens per request; "focus on the most important 20-50 terms" | [Deepgram pricing](https://deepgram.com/pricing), [Keyterm docs](https://developers.deepgram.com/docs/keyterm) |
| Google Cloud Speech-to-Text V2 (standard) | $0.016/min for 0–500k min/month, billed per second. $0.003/min for dynamic batch (not real time). | Model adaptation with `PhraseSet`/`CustomClass` and boost (max ~20) is for "proper names or domain-specific words"; `chirp_3` ignores boost | [Google STT pricing](https://cloud.google.com/speech-to-text/pricing) **[figures from a search snippet; the page did not render for me]**, [Model adaptation](https://docs.cloud.google.com/speech-to-text/docs/adaptation-model) |
| Google Gemini (audio straight into the LLM, no separate STT) | Audio input is 32 tokens/sec. `gemini-3.5-flash-lite`: $0.30/M audio input, $2.50/M output | Prompt carries the roster; one call does transcription and parsing together | [Gemini pricing](https://aistudio.google.com/docs/pricing), [Gemini audio](https://aistudio.google.com/docs/audio) |

Claude models take text and image input only, not audio ([Claude models overview](https://platform.claude.com/docs/en/about-claude/models/overview.md)). A Claude-based voice path therefore needs one of the STT services above first.

**Cost of a 15-second utterance** ("Anna and Bob beat Carl and Dee eleven seven, eleven nine"): `gpt-transcribe` ≈ $0.0011; Deepgram Nova-3 with keyterms ≈ $0.0014; Google V2 ≈ $0.004; Gemini audio ≈ 480 tokens ≈ $0.00015 of input. These are calculations from the prices above. Per-second billing applies only where noted.

**Roster size and hints:** a club with a few hundred players goes over Deepgram's 100-keyterm limit. Pass the 20–50 players most likely to appear (for example, those active in the last 30 days), or rely on roster matching after transcription.

---

## 2. Parsing free text or a transcript into a structured Match with an LLM

### 2.1 Approach

1. **Input:** the free text or transcript, today's date, and the active roster as a compact `id|displayName` list. A few hundred names is about 2–3k tokens **[estimate]**.
2. **Structured output:** Claude's `output_config.format` with a JSON schema "guarantee[s] schema-compliant responses through constrained decoding: Always valid: No JSON parsing errors". It is supported on `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5` ([Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs.md)). Limits: objects need `additionalProperties: false`; `oneOf`, `not` and recursive schemas are unsupported; `minimum`/`maximum` are stripped from the schema and become descriptions, so **validate scores in your own code** ([same page](https://platform.claude.com/docs/en/build-with-claude/structured-outputs.md)). OpenAI offers the same guarantee with Structured Outputs ([OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs)).
3. **Suggested schema:** for each of the 4 slots, `team` (1/2), `spokenName` (the raw string), `playerId` (nullable), `confidence` (high/medium/low) and `alternatives` (up to 3 ids). Then `games: [{team1Score, team2Score}]`, a `matchDate` if one was mentioned, and `issues: string[]` (for example "only 3 players named" or "'D' could be Dee or Dan").
4. **Validate on the server** (deterministic code, never the LLM):
   - Every `playerId` exists and isn't deleted.
   - The 4 players are distinct.
   - Every game score is a legal pickleball score under the same checks the manual form applies.
   - The winner the text claims ("beat") matches the scores.
5. **Confirmation, always:** pre-fill the existing Enter Match form with the result. Low-confidence or unresolved names show as chips with the alternatives. Nothing is saved until the user taps Submit. Unmatched names must **not** silently create shadow Players: `findOrCreateShadowPlayer` would make a typo into a duplicate profile.

### 2.2 Matching names to the roster (fuzzy matching, nicknames)

- **In the prompt:** with the whole roster in context, the LLM handles nicknames ("Bobby" for "Bob"), first-name-only references, and misheard names ("Dee" transcribed as "D"). That accuracy isn't published anywhere for this task **[unverified]**; measure it.
- **Deterministic backstop in Postgres:** `fuzzystrmatch` has `levenshtein`, `dmetaphone` and `daitch_mokotoff`. Note that `soundex`/`metaphone`/`dmetaphone` "do not work well with multibyte encodings (such as UTF-8)", and Daitch-Mokotoff is "significantly more useful for non-English names" ([PostgreSQL: fuzzystrmatch](https://www.postgresql.org/docs/current/fuzzystrmatch.html)). Trigram similarity is also an option ([PostgreSQL: pg_trgm](https://www.postgresql.org/docs/current/pgtrgm.html)). Supabase ships "over 50 extensions", which are enabled in the dashboard ([Supabase extensions](https://supabase.com/docs/guides/database/extensions)). That these two are among them is **[unverified]**; check the dashboard.
- **Nicknames:** the `Player` model has only `displayName`, with no alias field (`prisma/schema.prisma`). A small alias list, learned when a user confirms "Bobby → Bob", would raise accuracy over time. That would be a schema change.
- **Ambiguity rules:**
  - Two players share a first name: return both as `alternatives` and set `confidence: low`.
  - Fewer than 4 names: leave a slot empty.
  - Scores without a winner: infer the winner from the scores.
  - "We": resolve it to the signed-in user when the app passes that user's name.

### 2.3 Cost per call (one Match)

Assumptions **[estimate]**: about 3,500 input tokens (instructions, schema and roster) and about 1,000 output tokens (JSON plus adaptive thinking, which is on by default for Haiku 5.5 at `medium` effort ([models overview](https://platform.claude.com/docs/en/about-claude/models/overview.md))). Claude 4.7 and later use a tokenizer that produces about 30% more tokens for the same text ([Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing.md)); the estimate already rounds up for this.

| Model | Price, input / output per 1M tokens | ≈ Cost per Match | Source |
|---|---|---|---|
| **Claude Haiku 5.5** (`claude-haiku-5-5`, "Fastest") | $0.10 / $0.50 (prompts ≤100k tokens) | **≈ $0.00085** | [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing.md), [models overview](https://platform.claude.com/docs/en/about-claude/models/overview.md) |
| Claude Sonnet 5.5 (`claude-sonnet-5-5`) | $2 / $10 | ≈ $0.017 | [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing.md) |
| Claude Opus 5.5 (`claude-opus-5-5`) | $4 / $20 | ≈ $0.034 | [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing.md) |
| OpenAI `gpt-5-nano` | $0.05 / $0.40 | ≈ $0.0006 | [OpenAI pricing](https://developers.openai.com/api/docs/pricing) |
| OpenAI `gpt-6-luna` | $0.10 / $0.50 | ≈ $0.00085 | [OpenAI pricing](https://developers.openai.com/api/docs/pricing) |
| Google `gemini-3.1-flash-lite` | $0.25 / $1.50 (free tier also listed) | ≈ $0.0024 | [Gemini pricing](https://aistudio.google.com/docs/pricing) |

Notes:

- **Prompt caching** (cache reads cost 0.1× the input price on Haiku 5.5) helps only when Matches arrive within the cache lifetime of 5 minutes, or 1 hour at a higher write price ([Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing.md)). At club volume it hardly matters.
- **Batch API** (50% off) doesn't fit, because the user is waiting for the result.
- At about $0.001 per Match, **model choice should be decided on accuracy, not cost**. Even Sonnet 5.5 at 200 Matches a month is about $3.40.

---

## 3. Receiving results by SMS or a messaging app

**Common prerequisite for all three:** `Match.enteredByUserId` is required, and the schema has no phone number, Telegram ID or WhatsApp ID on `User` (`prisma/schema.prisma`). Each channel needs a verified link from a channel identity to a User, plus a way to confirm or correct the parse inside the chat (for example, "Reply YES to save, or open this link to edit").

### 3.1 Twilio SMS (US)

| Item | Cost | Source |
|---|---|---|
| SMS on a long code (10DLC), inbound or outbound | $0.0083 per segment | [Twilio US SMS pricing](https://www.twilio.com/en-us/sms/pricing/us) |
| Carrier fees (long code SMS) | Outbound $0.0035–$0.005. Inbound $0.0025–$0.0035 on AT&T, T-Mobile and US Cellular; none listed for Verizon | [Twilio US SMS pricing](https://www.twilio.com/en-us/sms/pricing/us) |
| MMS inbound (a photo by text) | $0.0165 + carrier fee ($0.009–$0.01) | [Twilio US SMS pricing](https://www.twilio.com/en-us/sms/pricing/us) |
| Phone number | Local $1.15/month; toll-free $2.15/month | [Twilio US SMS pricing](https://www.twilio.com/en-us/sms/pricing/us) |
| A2P 10DLC brand | Sole Proprietor (no EIN) $4.50 one-time; Low-Volume Standard $4.50; Standard $46 (includes secondary vetting). Fees changed 2025-08-01. | [Twilio Help: 10DLC fees](https://help.twilio.com/articles/1260803965530-What-pricing-and-fees-are-associated-with-the-A2P-10DLC-service-) **[figures from search results; the page did not render for me]**. The [Twilio 10DLC product page](https://www.twilio.com/en-us/phone-numbers/a2p-10dlc) still shows the older $4/$44. |
| Campaign vetting | $15 one-time, non-refundable, for every campaign type | [Twilio Help: Campaign Vetting FAQ](https://help.twilio.com/articles/11587910480155-A2P-10DLC-Campaign-Vetting-FAQ) **[via search results]** |
| Monthly campaign fee | Sole Proprietor $2/month; Low-volume mixed $1.50/month; Standard up to $10/month | [Twilio 10DLC page](https://www.twilio.com/en-us/phone-numbers/a2p-10dlc), [Twilio Help: fees](https://help.twilio.com/articles/1260803965530-What-pricing-and-fees-are-associated-with-the-A2P-10DLC-service-) |
| Sole Proprietor limits | 1 campaign, 1 phone number, 1 message per second; not allowed for anyone with an EIN | [Twilio Sole Proprietor FAQ](https://support.twilio.com/hc/en-us/articles/9550596959643-A2P-10DLC-Sole-Proprietor-Brands-FAQ) **[via search results]** |
| Approval time | "We estimate that it takes under one week to get campaign approval"; 10DLC "can take longer to complete than toll-free" | [Twilio 10DLC page](https://www.twilio.com/en-us/phone-numbers/a2p-10dlc) |
| Toll-free alternative | Verification needed before sending; sends from Pending/Restricted numbers are blocked (since 2024-01-31). Verification is free and takes about 3–5 business days. | [Twilio changelog](https://www.twilio.com/en-us/changelog/messaging-on-u-s--toll-free-phone-numbers-pending-verification-i); "free" and "3–5 days" are from [Twilio toll-free best practices](https://support.twilio.com/hc/en-us/articles/360038172934-Best-Practices-for-Using-Toll-Free-SMS-and-MMS-in-the-US-and-Canada) **[via search results; the page returned 403 to me]** |

**Setup effort:**

- Register a brand and a campaign, including sample messages, an opt-in description and an opt-out flow (STOP/HELP).
- Wait up to about a week for approval.
- Build an inbound webhook (`/api/sms`) on Vercel that verifies Twilio's signature, maps the sender's number to a User, parses the text, and replies with a summary and a confirm link.

Receiving without replying wouldn't give the confirmation step this app needs, so plan for outbound messages and the registration they require. A step-by-step setup (the `wizard` skill) would be warranted. **Effort: medium–high, and the carrier-compliance work never fully goes away.**

**Per-Match cost:** inbound $0.0083 plus about $0.003 carrier fee, then a confirmation reply at $0.0083 plus about $0.0045, ≈ **$0.024**, plus about $0.001 for the LLM. **Fixed cost:** about $3.15/month (number plus sole-proprietor campaign) and about $19.50 one-time. With a Standard brand it is up to $11.15/month and $61 one-time.

### 3.2 WhatsApp Business Platform (Cloud API)

- **Pricing:** since 2025-07-01 Meta charges per message, and "messages from users to businesses are free" ([Meta: WhatsApp pricing](https://developers.facebook.com/docs/whatsapp/pricing)). A user's message opens a 24-hour *customer service window*. During the window the business can send free-form, non-template messages.
- **From 2026-10-01:** each business phone number gets **1,000 free service messages per month**, and service messages beyond that are charged. Utility templates sent inside the window are now charged too ([Meta: WhatsApp pricing](https://developers.facebook.com/docs/whatsapp/pricing)). A club confirming a few hundred Matches a month stays inside the free tier.
- **Setup:** a Meta developer account, a business portfolio, a Messaging account, a business phone number, a permanent system-user token (the temporary token "expires quickly"), and a webhook ([Meta: Cloud API get started](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started)). Business verification, display-name approval and production messaging limits aren't covered on that page **[unverified]**.
- **Effort:** medium. Running cost is about $0 plus the LLM. How many US club members already use WhatsApp is **[unverified]**.

### 3.3 Telegram bot

- **Receiving:** via `getUpdates` long polling or `setWebhook`. A webhook gets "an HTTPS POST request" for each update, on port 443, 80, 88 or 8443 ([Telegram Bot API](https://core.telegram.org/bots/api)). A Vercel route works.
- **Voice and photos:** messages can carry `voice` (voice notes) and `photo`. Bots can download files "of up to 20MB in size" through `getFile` ([Telegram Bot API](https://core.telegram.org/bots/api), [Bots FAQ](https://core.telegram.org/bots/faq)). Voice notes would still need server-side STT (section 1.2).
- **Cost:** the Bot API docs list no fees for bots ([Telegram Bot API](https://core.telegram.org/bots/api)).
- **Effort:** low; create a bot with BotFather ([Telegram bot features](https://core.telegram.org/bots/features)). The catch is adoption: members must install Telegram and link their account once. US adoption is **[unverified]**.

---

## 4. Reading handwritten score sheets or whiteboards from a photo

### 4.1 What accuracy is realistic

- **Clean, modern handwriting is largely solved.** Crosilla, Klic and Colavizza (2025) benchmarked multimodal LLMs against Transkribus models. They found that proprietary models, "especially Claude 3.5 Sonnet", lead zero-shot, that MLLMs "perform excellently on modern handwriting", that they show a bias toward English, and that they have "limited ability to autonomously correct errors" ([arXiv 2503.15195](https://arxiv.org/abs/2503.15195)). The full paper reports character error rates around 1.7% on the IAM (English) and RIMES (French) handwriting datasets for GPT-4o-class models ([PDF](https://arxiv.org/pdf/2503.15195)) **[number taken from a search snippet of the PDF; not checked against its tables]**.
- **"In the wild", models trail humans and guess from priors.** WildHandBench (2026) has 500 handwritten documents (free text, *tables*, formulas) in real-world conditions. The best of 18 models reached **71.85%** against **77.09%** for humans, and **63–91% of model errors were "prior-driven"** (language priors over visual evidence) against 49% for humans ([arXiv 2608.22959](https://arxiv.org/abs/2608.22959)).
  - **Why this matters for scores:** a scrawled "11-9" could come back as a *plausible* score rather than the written one, with no sign of error. Score digits must be shown for confirmation, never auto-saved.
- **Anthropic's documented limits:** Claude "might hallucinate or make mistakes when interpreting low-quality, rotated, or very small images" ([Claude vision](https://platform.claude.com/docs/en/build-with-claude/vision.md)). Glare on whiteboards, tally marks, crossed-out scores and initials-only names are all in this territory.
- **Realistic expectation [estimate]:** on a clear photo of a neat score sheet that uses full names, the model should get most Matches fully right. On whiteboards with initials, tallies or several Matches crowded together, expect frequent per-Match errors. Use the model for a **draft**, not a record. To get a real number, build a small private evaluation set of about 30 photos. It must **not** go into the public repo, because the sheets carry member names.
- **Roster constraint helps:** giving the roster in the prompt turns "read an arbitrary name" into "pick one of N names". This is the same matching problem as section 2.2, and it is far easier than open transcription **[reasoned, not measured]**.

### 4.2 Vision LLM vs OCR + LLM

| Option | Cost per photo | Notes | Source |
|---|---|---|---|
| Claude Haiku 5.5, image plus roster, one call | ≈ $0.0013 (about 4,800 image tokens, 3,500 text tokens and 1,000 output tokens) | Images cost `⌈w/28⌉×⌈h/28⌉` tokens, capped at 4,784 tokens (2,576 px long edge) on Claude 4.7 and later models. Haiku 5.5 is listed as vision-capable. That it is on the high-resolution tier is **[inferred]** from "Claude 4.7 and later models". | [Claude vision](https://platform.claude.com/docs/en/build-with-claude/vision.md), [pricing](https://platform.claude.com/docs/en/about-claude/pricing.md) |
| Claude Sonnet 5.5, same call | ≈ $0.027 | Use this if the evaluation shows Haiku misreads handwriting | same |
| Google Cloud Vision `DOCUMENT_TEXT_DETECTION`, then an LLM to parse | $1.50 per 1,000 images after 1,000 free a month, plus about $0.001 for the LLM | OCR gives text and boxes. The table layout (which score belongs to which pair) has to be rebuilt by the LLM. | [Cloud Vision pricing](https://cloud.google.com/vision/pricing) **[figures via search results; the page did not render for me]** |
| AWS Textract `DetectDocumentText`, then an LLM | $0.0015 per page for the first 1M pages | Labels text as handwritten or printed | [Textract pricing](https://aws.amazon.com/textract/pricing/) **[via search results]** |

**Recommendation:** a single vision-LLM call, because it handles layout and roster matching together. Resize photos in the browser to about 1,600–2,600 px on the long edge before upload. That keeps the request small, and Claude downscales anything larger anyway ([Claude vision](https://platform.claude.com/docs/en/build-with-claude/vision.md)). One whiteboard photo can hold several Matches, so return an array of Matches and let the user confirm each one.

---

## 5. Latency and running cost per Match

Latency figures are **[estimates]**. The vendor pages cited here publish no latency numbers, except relative labels: Haiku 5.5 is listed as "Fastest" and Sonnet 5.5 as "Fast" ([models overview](https://platform.claude.com/docs/en/about-claude/models/overview.md)). Measure in a prototype.

Monthly figures assume **200 Matches a month** (an assumption).

| Channel | Pipeline | Latency, end to end [estimate] | Variable cost per Match | Fixed cost | ≈ Monthly at 200 Matches |
|---|---|---|---|---|---|
| **Typed or keyboard-dictated text** | text → Haiku 5.5 → pre-filled form | 1–3 s after Send | ≈ $0.001 | $0 | **≈ $0.20** |
| Web Speech API (in-browser STT) | browser STT → Haiku 5.5 | live transcript, then 1–3 s | ≈ $0.001 | $0 | ≈ $0.20. **Doesn't work in an iOS Home Screen PWA.** |
| Recorded voice → server STT | MediaRecorder → `gpt-transcribe` or Deepgram → Haiku 5.5 | 2–5 s after recording stops | ≈ $0.002 | $0 | ≈ $0.40 |
| Recorded voice → Gemini audio | one multimodal call | 2–5 s | ≈ $0.002 | $0 | ≈ $0.40 |
| **Photo of a score sheet** | resized image → Haiku 5.5 or Sonnet 5.5 | 3–10 s | ≈ $0.0013 (Haiku) to $0.027 (Sonnet) per photo, often several Matches per photo | $0 | ≈ $0.26–$5.40 |
| SMS (Twilio 10DLC) | inbound webhook → Haiku → confirmation SMS | 5–15 s round trip | ≈ $0.025 | ≈ $3.15–$11.15 a month; $19.50–$61 one-time; ~1 week approval | ≈ $8–$16 |
| WhatsApp Cloud API | webhook → Haiku → free-form reply | 3–10 s | ≈ $0.001 (inside the 1,000 free service messages) | $0, but Meta business setup | ≈ $0.20 |
| Telegram bot | webhook → Haiku (or STT/vision) → reply | 2–8 s | ≈ $0.001–$0.03 | $0 | ≈ $0.20–$5 |

Vercel function time for these short calls is not costed here **[unverified; check the project's plan]**.

### Comparison

| | Reliability of names | Reliability of scores | Build effort | Running cost | Works in the iOS PWA | Confirmation UX |
|---|---|---|---|---|---|---|
| Typed / dictated text + LLM | High with roster and confirmation | High (spoken digits) | **Low** | ~$0 | **Yes** | Existing form |
| Web Speech API + LLM | Medium (no roster bias on phones) | High | Low–medium | ~$0 | **No** (Home Screen) | Existing form |
| Server STT + LLM | Medium–high (keyterms, roster) | High | Medium | ~$0 | Likely; **[unverified]** | Existing form |
| Photo + vision LLM | Medium (initials, scrawl) | Medium (prior-driven misreads) | Medium | ~$0–$5 | Yes (file input) | Review list |
| SMS | Same as text | Same as text | **High** (10DLC, identity mapping) | ~$8–16/month | n/a | Weak (reply or link) |
| WhatsApp | Same as text | Same as text | Medium–high | ~$0 | n/a | Weak (reply or link) |
| Telegram | Same as text | Same as text | Medium | $0 | n/a | Weak (reply or link) |

---

## Most viable for a small club app

1. **Build "Quick entry" first.** It is one free-text box at the top of Enter Match, with a hint like *"Anna and Bob beat Carl and Dee 11-7, 11-9"*.
   - Users can type, or tap the **keyboard's microphone** to dictate. That works in the installed iOS PWA, where the Web Speech API does not.
   - A server route calls **Claude Haiku 5.5** with the active roster and a strict JSON schema, validates the result in code, and **pre-fills the existing form**. Nothing is saved until the user submits.
   - Uncertain names show as chips with alternatives. Unknown names never auto-create shadow Players.
   - Cost: well under $1 a month. Effort: small. It reuses the current form, validation and write path.
   - Test the write path with mocked Jest tests and a fixture set of made-up utterances, never with real submissions.
2. **Measure before going further.** Build an evaluation of about 50–100 synthetic utterances (nicknames, first names only, missing players, "we", three-game Matches) and track the share that needs no correction. Compare Haiku 5.5 with Sonnet 5.5. The cost difference (about $0.001 against $0.017 per Match) is small enough to pick purely on accuracy.
3. **Photo entry second, if the club really uses paper or whiteboards.** Use the same parse pipeline with an image, return an array of draft Matches, and require a review screen before saving. Start with Haiku 5.5 and switch to Sonnet 5.5 if a private evaluation on real sheets shows misreads. Keep those sheets out of the public repo.
4. **A dedicated in-app mic button (MediaRecorder → `gpt-transcribe` or Deepgram with keyterms) only if keyboard dictation proves too error-prone on names.** It adds about $0.001 per Match and a second vendor. Avoid OpenAI's deprecated `gpt-4o-*-transcribe` and Whisper models, which shut down on 2027-02-26.
5. **Skip SMS for now.** It costs the most to set up and keep compliant (10DLC or toll-free registration, opt-in/STOP handling, linking phone numbers to Users), it has the weakest confirmation step, and it saves little over opening the PWA. If the club already lives in a group chat, a **Telegram** bot (free) or **WhatsApp** (free within 1,000 service messages a month, heavier Meta setup) is a better messaging channel. Either one should reply with a link to the pre-filled form rather than save directly.
