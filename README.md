# Vana Saakshi

**Your land. Your voice. Your proof.**

Vana Saakshi ("forest witness") lets tribal forest families file, prove and track their land claims under the **Forest Rights Act, 2006** by simply speaking on a toll-free phone call. No smartphone, no reading, no paperwork. Officers get a clean dashboard where every piece of evidence is sealed against tampering.

Built for the Scaler × Wispr Flow **India Runs on Voice** hackathon · Theme: *Public infrastructure and civic services*.

---

## The problem

Under the Forest Rights Act, families who have farmed forest land since before 2005 can get a legal title (patta). In practice the process is written, slow and invisible:

- The claim form, the elders' statements and the appeals are all **written**, but many claimants can't read or write.
- Families **never know where their claim is**. It moves from the village committee to the taluk to the district, often for months.
- A large share of claims are rejected, often for "unclear boundary" or "insufficient evidence", and **paper records can be lost or changed**.

## The solution: one voice line + three dashboards

| Who | How they use it | What they do |
|---|---|---|
| **Family** | Toll-free call (no app) · or the web portal if someone can read | File a claim by answering spoken questions, hear the status, get callbacks, appeal, get emergency help |
| **Witness (village elder)** | Toll-free call only | Give a statement for a claim. The AI asks questions **without revealing the answers** and scores how well they match |
| **FRC member** | Web app | Sees the village's claims as they arrive, records the Gram Sabha decision (with quorum check) |
| **Field officer** | Web app on a phone | Fixes the visit date (the family is called automatically), walks the boundary with GPS, checks witnesses in person |
| **SDLC officer** | Web app | Sub-Divisional Level Committee: checks the Gram Sabha resolution and the evidence, then passes the claim to the DLC, sends it back, or rejects it |
| **DLC officer** | Web app | District Level Committee: gives the final decision. Approval is **locked** if a record was changed |
| **Admin** | Web app | Creates officer accounts (Officer ID checked against the department list) and can switch them off |

### The claim process

```
Call → Filed → FRC → Witnesses → Field visit → Gram Sabha → Sub-division → District → Title
                       ↑ elders call      ↑ GPS walk                  (appeal within 60 days if rejected)
At every step, Vana Saakshi calls the family back in their language.
```

### What makes it trustworthy

- **Read-back on every answer.** "You said 40 years. Is that right?" Nothing is filed without a spoken "yes, submit".
- **Fallbacks.** If speech fails twice, the caller uses the keypad ("Press 1 for ragi…"). Danger words ("snake", "bleeding") jump straight to emergency.
- **Blind witness questions.** Witnesses are told only *who* and *where*, never the answers. Flags appear for relatives, other villages, shared phones and witnesses who show up on too many claims.
- **Tamper-evident seal.** Every claim form, witness statement and field report is hashed (SHA-256) into an append-only chain. If anyone edits a record, the committee sees exactly what changed and approval locks until the sealed version is restored. Every action goes to an audit log.
- **Humans decide.** The AI files, asks and flags. Officers and the Gram Sabha make every decision.

---

## Run it (2 minutes)

You need **Node.js 18 or newer**. There's nothing to install: zero dependencies.

```bash
cd "Vana Saakshi"
npm start
```

Open **http://localhost:3000** in Chrome (best for speech).

On a Mac you can also double-click **`start.command`**.

It works **without any API key**. Speech uses the browser's built-in recognition, and the understanding uses built-in rules. You can always type or use the on-screen keypad too.

### Optional: Groq for better voice AI

1. Copy `.env.example` to `.env`.
2. Add your key: `GROQ_API_KEY=your_key_here` (free at console.groq.com).
3. Restart with `npm start`.

With a key, speech-to-text uses **Groq Whisper** (works for Tamil, Hindi and other Indian languages). Answers are understood by a **Llama** model on Groq, and replies are translated into the chosen language. `.env` is in `.gitignore`. **Never commit your key.**

### Demo accounts

The story so far: Sanchay from Sholur called the toll-free line and filed claim VS-1001. Calling the line registers the caller's number, so he can sign in. Officer accounts are pre-made. Sign-in uses a one-time code. There's no SMS gateway in the prototype, so the code is shown on screen and filled in for you.

| Role | Phone |
|---|---|
| Family · Sanchay (filed claim VS-1001 by phone) | 98430 12345 |
| New family | Create an account with any number |
| FRC member (Sholur) | 90000 00002 |
| Field officer | 90000 00003 |
| SDLC officer | 90000 00007 |
| DLC officer | 90000 00004 |
| Admin | 90000 00001 |

**Create account is for families only.** Officers can't register themselves: the admin creates their account and gives them their sign-in number. New families also get an account automatically the first time they call. To start fresh: `npm run reset`.

### Live demo (Firebase Hosting)

The live link runs on **Firebase Hosting** (free Spark plan), which only serves static files. So `build-web.js` packs the whole backend (call engine, workflow, seal ledger) into `public/js/offline.js`, and the app runs it **inside the visitor's browser** when no server answers. Every feature works, and data is saved in that browser (there's a "Reset demo data" link on the sign-in page). Voice uses Chrome's speech recognition; Groq is only used by the Node server.

To deploy:

```bash
cd "Vana Saakshi"
npx firebase-tools login        # sign in with the Google account that owns the project
npm run deploy                  # builds offline.js and deploys → https://vana-saakshi.web.app
```

`firebase.json` and `.firebaserc` (project `vana-saakshi`) are already set up. The app doesn't use any Firebase database, so the Firebase web SDK config isn't needed.

### Test

```bash
npm test
```

This runs the whole process through the API: a claim call with a misheard answer and keypad fallback, two witnesses, the callback, the field report, the Gram Sabha quorum check, both committees, tamper detection, restore and title, families-only sign-up, admin-created officers, and the emergency and status calls.

---


### Sealed call records

Every call is sealed into the ledger (SHA-256, chained to the block before) the moment it ends.
In **My calls**, tap a call to see a plain-language report of what happened, listen to it again,
and preview, download or save as PDF its **certified call record**. Anyone can check a record at
`#/check`: upload the downloaded file, or type the record number and verification code printed on it.
Change even one letter and the check shows exactly what was changed.

## How it's built

```
public/            Web app (no framework, no build step)
  js/phone.js      Phone line simulator: phone UI, live transcript, keypad, callbacks
  js/family.js     Family portal: home, my claim, my calls, ask by voice
  js/officers.js   FRC, field visit (GPS walk), committee review, admin, audit log
  js/voice.js      Text-to-speech + speech-to-text (Groq Whisper or browser)
lib/
  engine.js        The call engine: what the AI says, step by step
  workflow.js      FRA process rules, witness scoring, automatic callbacks
  ledger.js        SHA-256 hash-chain seal, verify, diff, restore
  nlp.js           Built-in understanding (numbers, yes/no, intents, crops)
  groq.js          Optional Groq Whisper + Llama (falls back safely)
  store.js         JSON file database (data/db.json)
  seed.js          Starting data: Nilgiris officer accounts only, no claims
server.js          Zero-dependency Node HTTP server
lib/api.js         All API rules (shared by the server and the in-browser live demo)
build-web.js       Packs lib/ into public/js/offline.js for static hosting
firebase.json      Firebase Hosting config (project: vana-saakshi)
test/flow.test.js  End-to-end test
```

**The phone line in production (Phase 2).** The browser simulator calls the same `/api/phone/*` endpoints that a telephony provider (Exotel or Twilio) would call through webhooks. Audio from the call goes to Whisper, and the engine's reply goes back as speech. Callbacks become real outbound calls. The engine, workflow and ledger don't change.

## Honest limits of this prototype

- The toll-free number is **simulated in the browser**. Real telephony is Phase 2.
- OTP codes are shown on screen (no SMS gateway yet).
- Screens are in English; voice works in the chosen language when a Groq key is set.
- The ledger is a local hash chain, not a public blockchain. It proves tampering, but it doesn't stop someone with server access from deleting everything (Phase 2: anchor daily chain hashes publicly).
- Market prices, schemes and health info are sample data.

## License

MIT
