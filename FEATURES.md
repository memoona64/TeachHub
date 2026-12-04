# TeachHub Features

This guide describes features currently implemented in the TeachHub application.
AI integrations and worksheet storage require their respective server credentials
to be configured.

## What TeachHub does

TeachHub is a workspace for teachers to create structured lesson playbooks, adapt
shared lessons, and suggest improvements to the original author. It is designed
for teachers across subjects and grade levels, including tutors.

The central rule is that AI produces drafts only. A teacher reviews, edits,
accepts, or rejects AI suggestions. AI does not directly replace lesson content.

## Accounts and access

- Teachers can create an account with their name, email, and password, or sign in
  with an existing account.
- Registration requires a password of at least 12 characters. Existing accounts
  can continue signing in with their existing password.
- Sessions use a signed JWT. The client restores the session when the app is
  reopened and provides a sign-out action.
- Login attempts are throttled using MongoDB-backed counters: up to 10 attempts
  per IP/email pair and 50 attempts per IP in a 15-minute window. A throttled
  login receives HTTP 429 and a `Retry-After` header.
- Private playbooks are visible only to their owner. Shared playbooks can be
  viewed by signed-in teachers.
- Improvement requests are visible only to the original playbook author, the
  contributor, and the owner of the contributing version.

## Browse and discover playbooks

The **Browse** page lists shared playbooks and the signed-in teacher's own
playbooks. Teachers can search across playbook titles, subjects, grade levels,
and lesson-block text, and filter by subject, grade level, and tag.

Playbook cards show the title, author, subject, grade, visibility, tags, total
estimated duration, and fork count. The **My playbooks** page lists the
teacher's own private and shared playbooks, including copies marked **Your
version**.

The available tags are:

- Attention support
- Low resource
- Thinking first

## Create and edit playbooks

A playbook has a title, subject, grade level, visibility, tags, and an ordered
list of lesson blocks. Title, subject, and grade level are required. Visibility
defaults to **Private**; the owner can choose **Shared** to let other signed-in
teachers view and copy the lesson.

Supported block types include:

- Objective
- Hook
- Activity
- Focus reset
- Thinking check
- Resource
- Classroom note
- Custom block with a teacher-defined label

Each block can have rich-text content and an estimated duration. The editor
supports headings, bold, italic, underline, ordered and unordered lists, links,
undo, and redo. Blocks can be added, removed, reordered, and edited. The total
playbook duration is calculated from block durations.

Existing playbooks autosave after edits and show a draft/saving/saved status.
New playbooks are created when the teacher saves. Only the playbook owner can
edit or delete it. Deletion requires confirmation; existing forks remain
standalone versions, while requests tied to the deleted playbook are removed.

## Import a lesson plan

The **Import plan** flow turns existing lesson notes into editable blocks:

1. Add a title, subject, and grade level, then paste plan text or upload a file.
2. Ask the Import Agent to organize the content into lesson blocks.
3. Review the AI draft: edit or remove blocks, then accept the set of blocks.
4. Choose private or shared visibility and save the playbook.

Paste input is limited to 8,000 characters. DOCX and PDF files up to 4 MB can
also be imported. The server extracts text and places it into the same review
flow; the Import Agent then processes it. Files that yield less than 50
characters of text (such as many scanned PDFs) are rejected with a prompt to
paste the text instead. Extraction has a 15-second timeout.

The Import Agent is instructed to organize, not add or remove, the teacher's
ideas. Book references are represented as resource metadata; the agent must not
copy book pages or invent missing references. Imported content is sanitized
before it is shown or saved.

## Resource references and worksheets

Resource blocks record references such as a source, unit, pages, note, and
optional link. A source is required, and links must use `http` or `https`.
Resource blocks are references only: they are not a place to upload or paste
book pages.

Teachers can attach their own worksheet to an Activity or Resource block after
confirming that they created the file. Supported formats are PDF, DOCX, PNG,
JPG/JPEG, and WebP, up to 4 MB. The server validates file signatures, and
Cloudinary stores attachments when its credentials are configured. Owners can
replace or remove attachments; unused files are cleaned up when possible.

Worksheet attachments are optional and unavailable until Cloudinary is
configured. Book pages and third-party materials should not be uploaded.

## Make a private version of a shared playbook

On a shared playbook, **Make my version** creates a private copy owned by the
teacher. The copy keeps the original title, subject, grade, tags, blocks, and
resource references, and records the source playbook and its author for
attribution. The new owner can edit the copy without changing the original.

## Adapt a lesson with AI

The owner of a playbook can use **Adapt with AI** and choose one of three goals:

- **Shorter focus chunks:** break long activities into shorter segments and
  include focus resets.
- **Support / Core / Challenge:** draft differentiated activity levels.
- **Thinking-first tasks:** add tasks centered on student reasoning.

The teacher describes the class context (up to 2,000 characters). The app
reminds teachers not to include student names or personal information. The
server also limits AI input to 8,000 characters and applies a limit of 20 AI
requests per user per hour.

Suggestions are labelled **AI draft** and include a reason when available. A
teacher can edit, accept, or reject each suggestion. Accepting applies that
suggestion to the teacher's playbook through the normal save route; generating
or rejecting suggestions does not change the playbook. The AI is instructed to
keep learning objectives intact, avoid inventing facts, and treat resource
content as reference-only.

## Suggest an improvement

An owner of a forked version can send an improvement request to the original
playbook's author. The contributor supplies a message of up to 2,000
characters. At submission, TeachHub stores a snapshot of the proposed blocks,
so later edits to the fork do not change what the author reviews.

The **Improvements** page has:

- **Received:** suggestions made to the teacher's playbooks.
- **Sent:** requests the teacher has submitted.

An open request can be declined by either the original author or the
contributor. The original author alone can accept it or save it as a variant.
Requests cannot be merged or saved as variants a second time after their status
has changed.

## Review, accept, or save as a variant

The improvement review page presents the original and proposed lesson blocks
side by side, with differences highlighted. The PR Review Agent can provide a
summary, list block changes, assess whether objectives remain intact, comment
on pacing, and recommend merging, saving as a variant, or discussing further.
The recommendation is advisory; the author makes the final decision.

The original author can:

- **Accept improvement:** replace the original playbook's blocks with the
  submitted snapshot. Other playbook metadata remains unchanged.
- **Save as variant:** retain the submitted snapshot as a separate private
  version rather than replacing the original.
- **Decline:** close the request without accepting it.

The contributor can decline their own open request. Merged contributors are
credited on the original playbook. For shared originals, saved variants can be
listed and opened in a read-only view; open and declined requests are not shown
as public variants.

## Profile and activity

The **Profile** page displays the signed-in teacher's name and email, plus
personal totals for:

- Playbooks created (excluding forks)
- Forks made
- Improvements sent
- Improvements accepted

The contribution graph shows the last 365 UTC days. It counts playbook
creations, forks, improvement requests submitted, and the teacher's requests
accepted by merge. Only days with activity are returned by the API; the graph
fills in the zero-activity days. The graph includes tooltips and a light/dark
theme-aware intensity legend. Activity is scoped to the signed-in user.

## Navigation, themes, and usability

The application includes Browse, My playbooks, Improvements, Import plan, and
Profile navigation. On smaller screens the navigation collapses into a mobile
menu. Teachers can switch between light and dark themes; their selection is
stored in the browser.

Protected pages require sign-in. The app provides loading, empty, and error
states, retry actions where appropriate, keyboard-operable controls, and
responsive layouts.

## AI providers and safeguards

AI requests run on the server, not directly from the browser. The app supports
Gemini and Grok providers, can fall back to another configured provider, and
requires valid JSON responses. Invalid JSON is retried once. Successful
responses are cached in an in-memory cache (up to 200 entries, with a default
24-hour lifetime).

The three AI workflows are:

1. **Import Agent:** formats a plan into a title and lesson blocks.
2. **Differentiation Agent:** drafts lesson adaptations for the selected goal
   and class context.
3. **PR Review Agent:** summarizes a submitted improvement for the reviewer.

All AI output is treated as a draft. The AI routes require authentication,
validate input sizes, and return errors if a provider is unavailable or its
response does not match the expected JSON structure.

## Main application pages

| Page | Purpose |
|---|---|
| Sign in / Create account | Authenticate or register a teacher |
| Browse | Search and filter shared and personally owned playbooks |
| My playbooks | Manage the signed-in teacher's private and shared playbooks |
| Playbook view | Read a lesson, fork it, edit it if owned, or propose an improvement from a fork |
| New/Edit playbook | Create, structure, and maintain lesson blocks |
| Import plan | Convert pasted or uploaded lesson-plan text into reviewed blocks |
| Improvements | View received and sent requests |
| Improvement review | Compare versions, request an AI review, and choose an allowed action |
| Variant view | Read a saved variant without editing it |
| Profile | View personal activity totals and contribution graph |

## API capabilities

All API paths are prefixed with `/api`. Registration and login are public;
playbook, profile activity, AI, and improvement routes require a valid JWT.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Check API availability |
| POST | `/auth/register` | Create an account |
| POST | `/auth/login` | Sign in and receive a JWT |
| GET | `/auth/me` | Load the signed-in user's profile |
| GET | `/users/me/activity` | Load private activity totals and daily contributions |
| GET, POST | `/playbooks` | List or create playbooks |
| GET | `/playbooks/:id` | View a shared or owned playbook; private playbooks are owner-only |
| PUT | `/playbooks/:id` | Update a playbook owned by the signed-in teacher |
| DELETE | `/playbooks/:id` | Delete a playbook owned by the signed-in teacher |
| POST | `/playbooks/:id/fork` | Create a private copy of a shared playbook |
| GET | `/playbooks/:id/variants/:prId` | Read a saved variant |
| GET | `/playbooks/attachments/config` | Check whether worksheet storage is configured |
| POST | `/playbooks/import-file` | Extract text from a DOCX or PDF lesson plan |
| POST | `/playbooks/:id/attachments` | Add a worksheet attachment to a lesson block |
| DELETE | `/playbooks/:id/attachments/:blockId` | Remove a worksheet attachment |
| GET, POST | `/pull-requests` | List scoped improvements or submit a new one |
| GET | `/pull-requests/:id` | View an improvement if authorized |
| POST | `/pull-requests/:id/merge` | Accept an open improvement as the original author |
| POST | `/pull-requests/:id/variant` | Save an open improvement as a variant |
| POST | `/pull-requests/:id/decline` | Decline an open improvement if authorized |
| POST | `/agents/import-plan` | Convert lesson text into draft blocks |
| POST | `/agents/differentiate` | Generate draft adaptations |
| POST | `/agents/review-pr` | Generate an AI review summary |

## Technology and configuration

- **Client:** React, Vite, React Router, Axios, Tailwind CSS, and Lucide icons.
- **Server:** Node.js and Express.
- **Database:** MongoDB Atlas through Mongoose.
- **Authentication:** JWT and bcryptjs.
- **AI:** Gemini and/or Grok, configured on the server.
- **Worksheet files:** Cloudinary, when configured.
- **Deployment:** the client and API can be deployed as separate projects.

The client uses `VITE_API_URL` for the API base URL. The server uses
`MONGO_URI`, `JWT_SECRET`, and `CLIENT_URL`; AI features additionally need a
provider key, and worksheet attachments need Cloudinary credentials. See
[README.md](./README.md) for local setup and deployment instructions. Do not
put server secrets in client variables or commit `.env` files.
