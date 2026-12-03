# TeachHub: Implementation Plan (for AI coding agent)

> Read this whole file first. Build **one phase at a time** (see Section 11). After each phase, run the acceptance check, then stop and wait for confirmation before starting the next phase. Do not add features that are not in this file.

## 1. Product summary

TeachHub is a collaborative platform where teachers create structured lesson playbooks, fork other teachers' playbooks ("Make my version"), adapt them with AI agents, propose improvements to the original author, and have the author accept the improvement or save it as a variant, with clear attribution.

- **Buildathon theme:** Agents of Change
- **Core principle:** AI agents only produce **drafts**. The teacher always approves. AI never overwrites a teacher's playbook.
- **Audience:** teachers of all grade levels and subjects, including private tutors. Grade and subject are filters, not restrictions. Do not hard-code any grade or subject in the logic.

## 2. Tech stack

| Layer | Choice |
|---|---|
| Frontend | React (Vite), React Router, Axios, Tailwind CSS, Lucide icons |
| Backend | Node.js, Express |
| Database | MongoDB Atlas (Mongoose) |
| Auth | JWT + bcryptjs |
| AI | Free-tier LLM API, called only from the backend (key in `.env`) |
| File parsing (optional phase) | multer, mammoth (DOCX), pdf-parse (PDF) |
| Deploy | Vercel (client), Render (server) |

Never expose the AI API key to the frontend. Never commit `.env`.

## 3. Project structure

```
teachhub/
  server/
    src/
      app.js
      seed.js
      config/db.js
      middleware/auth.js
      models/User.js
      models/Playbook.js
      models/PullRequest.js
      routes/auth.js
      routes/playbooks.js
      routes/pullRequests.js
      routes/agents.js
      routes/importFile.js        (optional phase)
      services/aiClient.js
      services/cache.js
    .env
    package.json
  client/
    src/
      main.jsx
      App.jsx
      index.css
      api.js
      AuthContext.jsx
      pages/Login.jsx
      pages/Home.jsx
      pages/PlaybookView.jsx
      pages/PlaybookEditor.jsx
      pages/ImportPlan.jsx
      pages/PullRequestReview.jsx
      components/Layout.jsx
      components/BlockEditor.jsx
      components/AgentPanel.jsx
      components/DiffView.jsx
      components/blocks/ResourceBlock.jsx
      components/ui/ (Button, Card, Pill, Input, Modal, Toast)
    package.json
```

## 4. Environment variables

`server/.env`
```
PORT=5000
MONGO_URI=
JWT_SECRET=
AI_API_KEY=
CLIENT_URL=http://localhost:5173
```
`client/.env`
```
VITE_API_URL=http://localhost:5000
```

## 5. Data models

### User
```js
{ name, email (unique), passwordHash, subject, gradeLevel, createdAt }
```

### Playbook
```js
{
  title: String,
  author: ObjectId (User),
  forkedFrom: ObjectId (Playbook) | null,
  subject: String,
  gradeLevel: String,
  tags: [String],                 // "attention-support" | "low-resource" | "thinking-first"
  visibility: 'private' | 'shared', // DEFAULT 'private'
  ownContentConfirmed: Boolean,   // "This plan is my own" checkbox
  blocks: [{
    id: String,
    type: String,                 // objective | hook | activity | focus-reset | thinking-check | resource | classroom-note
    content: String,
    durationMin: Number,
    resource: {                   // only for type === 'resource'
      source: String, unit: String, pages: String, note: String, link: String
    },
    attachment: { name: String, url: String, mime: String }  // optional; teacher's own worksheet only
  }],
  createdAt, updatedAt
}
```

### PullRequest
```js
{
  playbook: ObjectId,   // original
  fork: ObjectId,       // contributor's version
  proposedBlocksSnapshot: [Block], // captured at PR creation; used for review, merge, and variant
  author: ObjectId,     // who suggested
  message: String,
  status: 'open' | 'merged' | 'saved-as-variant' | 'declined',
  aiSummary: Object,    // output of PR Review Agent
  createdAt
}
```

## 6. API routes

All routes except register/login require a valid JWT.

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create user |
| POST | `/api/auth/login` | Login, return JWT |
| GET | `/api/playbooks` | List shared playbooks plus the user's own; filters: subject, grade, tag, search |
| POST | `/api/playbooks` | Create playbook |
| GET | `/api/playbooks/:id` | Get one (private only visible to owner) |
| PUT | `/api/playbooks/:id` | Update (owner only) |
| POST | `/api/playbooks/:id/fork` | "Make my version": copy, set author to current user, set `forkedFrom` |
| POST | `/api/playbooks/import-file` | (optional) upload DOCX/PDF, return extracted text |
| POST | `/api/pull-requests` | Suggest an improvement |
| GET | `/api/pull-requests/:id` | Get PR with both versions |
| POST | `/api/pull-requests/:id/merge` | Accept improvement (original author only) |
| POST | `/api/pull-requests/:id/variant` | Save as variant (original author only) |
| POST | `/api/agents/import-plan` | Import Agent |
| POST | `/api/agents/differentiate` | Differentiation & Inclusion Agent |
| POST | `/api/agents/review-pr` | PR Review & Merge Agent |

**Rules**
- A private playbook must never be returned to anyone except its owner.
- Only the original author can merge or save as variant. Merge replaces the original's blocks with the fork's blocks and sets status `merged`. Keep attribution to the contributor.
- Every AI route: login required, input length limit (8,000 characters), cache by hash of the input, JSON parse with one retry, clear error on failure.

## 7. AI agents

General rules for all agents: return **only valid JSON**; outputs are **drafts**; never write to the database directly from an agent route (the frontend applies accepted items through normal playbook routes); do not invent facts.

### 7.1 Import Agent (`POST /api/agents/import-plan`)
Input: `{ text }`. System prompt:
```
You will receive a teacher's lesson plan as plain text.
Return ONLY valid JSON: { "title": "", "blocks": [ { "type": "", "content": "", "durationMin": 0 } ] }
Allowed types: objective, hook, activity, focus-reset, thinking-check, resource, classroom-note.
If the text mentions a book, unit or page, create a "resource" block with that reference only. Do not copy book content.
Do not add, remove or rewrite the teacher's ideas. Only organize them into blocks.
If a duration is not stated, use 0.
```

### 7.2 Differentiation & Inclusion Agent (`POST /api/agents/differentiate`)
Input: `{ playbookId, classContext, mode }` where mode is `focus-chunks | tiers | thinking-first`. System prompt:
```
You are a teaching assistant helping a teacher adapt a lesson.
You will receive lesson blocks and a class context.
Return ONLY valid JSON: { "suggestions": [ { "blockId": "", "type": "", "content": "", "durationMin": 0, "reason": "" } ] }.
Rules:
- Keep learning objectives unchanged.
- For "focus-chunks": split long activities into chunks of 5-7 minutes and add a short focus-reset move between them.
- For "tiers": give Support, Core and Challenge versions of each activity.
- For "thinking-first": add tasks that require student reasoning without AI, such as error-spotting, explain-your-steps, or a live class discussion.
- Match the language and grade level of the original lesson.
- Never invent facts. These are drafts for the teacher to review.
```

### 7.3 PR Review & Merge Agent (`POST /api/agents/review-pr`)
Input: original blocks, proposed blocks, PR message. System prompt:
```
You are a reviewer comparing two versions of a lesson playbook.
Return ONLY valid JSON:
{ "summary": "", "changes": [ { "blockId": "", "change": "" } ],
  "objectivesIntact": true, "pacingNote": "",
  "recommendation": "merge | save-as-variant | needs-discussion", "reason": "" }
Check: (1) are the learning objectives still covered, (2) does total duration stay reasonable, (3) what is genuinely new.
Be honest and brief. The author makes the final decision.
```

### 7.4 aiClient skeleton (`server/src/services/aiClient.js`)
```js
const cache = require('./cache');

async function askAI(systemPrompt, userContent, cacheKey) {
  const cached = cache.get(cacheKey);
  if (cached) return cached;
  // Call the chosen free-tier provider here using its official SDK/docs.
  // Read the key from process.env.AI_API_KEY.
  const raw = await callProvider(systemPrompt, userContent);
  let parsed;
  try { parsed = JSON.parse(raw); }
  catch (e) { /* retry once, then throw a clear error */ }
  cache.set(cacheKey, parsed);
  return parsed;
}
module.exports = { askAI };
```
Strip markdown code fences from the model output before `JSON.parse`.

## 8. Import plan (how teachers upload plans)

Single page `ImportPlan.jsx`, three steps with a progress indicator:

1. **Add your plan:** tabs "Paste text" | "Upload file". Fields: Title, Subject, Grade (only these 3 required). Checkbox: "This plan is my own." Button: **Convert to blocks**.
2. **Review blocks:** show the Import Agent's blocks with an "AI draft" label. Each block: Edit | Remove. Button: Accept all.
3. **Save:** visibility **Private** (default) or Shared. Button: **Save playbook**.

Upload tab (optional phase): DOCX or PDF, max 5 MB. Extract text on the server, put it in the paste box, then use the same flow. Scanned PDFs are not supported: if extracted text is shorter than 50 characters, return the error "No text found (the file may be scanned). Please paste the text instead."

## 9. Books and worksheets

- **Do not** allow uploading book pages or third-party content.
- Add a block type **resource** (source, unit, pages, note, optional link). UI helper text: "Add a reference only. Do not upload or paste book pages."
- A teacher's **own** worksheet may be attached to a block (PDF/DOCX/PNG/JPG, max 5 MB) only with the "This is my own" checkbox. (Optional phase.)

## 10. UI and design system

**Direction:** calm, clean, professional (similar in feel to Notion or Linear). No emojis, cartoon icons, mascots, bright multi-colour buttons, or playful copy.

### 10.1 Rules
1. One primary action per screen.
2. Generous white space; few elements at once.
3. One accent colour; everything else neutral.
4. Plain, short labels. No Git terminology in the UI.
5. Always show status: Private / Shared, Draft / Saved, AI draft.
6. AI output always labelled "AI draft" with Accept / Edit / Reject.
7. Mobile-first (many teachers will use phones); touch targets at least 44px.
8. Accessibility: contrast at least 4.5:1, visible focus rings, full keyboard operation.

### 10.2 Design tokens
```css
:root {
  --bg: #FAFAF9;
  --card: #FFFFFF;
  --border: #E5E7EB;
  --text: #111827;
  --muted: #6B7280;
  --accent: #0F766E;
  --accent-hover: #115E59;
  --ai-bg: #EEF2FF;
  --ai-border: #C7D2FE;
  --success: #15803D;
  --warning: #B45309;
  --error: #B91C1C;
}
```
- Font: Inter (fallback: system sans-serif). Page title 28px semibold, section title 18px semibold, body 15-16px with line-height 1.6, helper text 13px muted.
- Buttons: radius 8px; primary (accent fill), secondary (white + border), text-only. Cards: white, 1px border, radius 12px, subtle shadow.
- Block types: small grey pill labels ("Objective", "Activity", "Focus reset", "Thinking check", "Resource", "Classroom note"). No multi-colour block styling; at most a thin left border.
- Icons: Lucide only, thin line, used sparingly.
- Empty states: one plain sentence plus one button. Loading: simple spinner with "Drafting suggestions...". Errors: plain and helpful.

### 10.3 Wording
| Place | Text |
|---|---|
| Fork button | Make my version |
| Create PR | Suggest an improvement |
| Merge | Accept improvement |
| Variant | Save as variant |
| AI label | AI draft |
| AI note | AI only drafts suggestions. Nothing changes without your approval. |

Tone: clear, respectful, direct. No "Awesome!" or "Oops!".

### 10.4 Screens
- **Layout:** top bar with TeachHub | Browse | My playbooks | **Import plan** (primary) | Profile. Hamburger on mobile.
- **Home (`Home.jsx`):** search box; filters Subject, Grade, Tags; responsive card grid (3 columns desktop, 1 mobile). Card: title, author, duration, tags, fork count, View button.
- **Playbook view (`PlaybookView.jsx`):** title, author, grade, subject, duration, visibility; primary button Make my version. Main column shows blocks in order. Sidebar: Adapt with AI, "Forked from ...", suggestions.
- **Import plan (`ImportPlan.jsx`):** see Section 8.
- **Editor (`PlaybookEditor.jsx`, `BlockEditor.jsx`):** vertical block list with type label, content, duration; "+ Add block" dropdown; drag handle to reorder; autosave indicator.
- **Adapt with AI (`AgentPanel.jsx`):** field "Describe your class"; options Shorter focus chunks | Support / Core / Challenge | Thinking-first tasks; button Generate suggestions; each suggestion card shows the reason and Accept | Edit | Reject.
- **Review (`PullRequestReview.jsx`, `DiffView.jsx`):** two columns Original | Proposed with changed blocks lightly highlighted; AI summary card (what changed, objectives intact, pacing note, recommendation); buttons Accept improvement (primary) | Save as variant | Decline; helper "AI's recommendation is only a guide. The final decision is yours."

## 11. Build phases (do in order)

| Phase | Build | Acceptance check |
|---|---|---|
| 1 | Server and client setup, DB connection, register/login, layout, design tokens, UI components | User can register and log in; token stored; Home page loads |
| 2 | Playbook CRUD, block editor, list, view, visibility filtering | New playbook appears in list; private playbook hidden from other users |
| 3 | Import plan (paste) and Import Agent, with cache | Pasted plan becomes blocks, can be edited and saved as private |
| 4 | Fork ("Make my version") | Forked copy shows "Forked from" with original author |
| 5 | Differentiation Agent and Adapt with AI panel | Suggestions appear; Accept/Reject works; original unchanged until accepted |
| 6 | Pull requests, DiffView (matched by block id / sourceBlockId), PR Review Agent, merge / variant | Merge updates the original; only the original author can merge or save as variant; third users cannot view a PR |
| 6b | Improvements inbox (Received / Sent), Variants card and "Improved with help from" credit on the original playbook, read-only variant view | A third user sees variants and contributors on a Shared playbook; open or declined requests are never shown to others |
| 7 | Resource reference block (editor, view, fork/PR/merge, diff, variant view, link validation, AI-safe) | Resource block survives fork, PR and merge; only http/https links are accepted |
| 8 | Delete playbook (with confirmation), AI rate limit per user, privacy note on Import and Adapt, contribution note on Suggest an improvement, "Your version" label on forks, seed script (10-20 demo playbooks across a mix of grades and subjects, safe to run twice), empty/loading/error states, helmet and CORS | Demo flow runs with no empty pages; AI calls are limited per user; deleting asks for confirmation |
| 9 | Deploy to Vercel (client/vercel.json SPA rewrite) and Render (all env vars), Atlas network access | Live link works end to end; refreshing any page does not return 404 |
| Optional | DOCX/PDF upload, own-worksheet attachment | Uploaded file text appears in Import plan |



## 12. Quality checklist

- [ ] Private playbooks never leak to other users
- [ ] Merge and variant restricted to the original author
- [ ] AI routes validate input length, require login, cache results, handle bad JSON
- [ ] AI never writes to a playbook without a teacher's explicit action
- [ ] No API keys in client code; `.env` in `.gitignore`
- [ ] Works at 360px width; one primary button per screen
- [ ] Loading, empty, and error states exist on every page
- [ ] No emojis, bright colours, or playful wording in the UI

## 13. Demo flow (3 minutes)

1. Problem and survey results (20 s)
2. Import a real plan by paste, review blocks, save (30 s)
3. A second teacher clicks Make my version (20 s)
4. Adapt with AI: "short attention span", accept suggestions (40 s)
5. Suggest an improvement (20 s)
6. AI review summary, then Accept improvement (30 s)
7. Close: "AI agents help. The teacher brings the change." (20 s)

Prepare cached AI results in case the API fails during the demo.