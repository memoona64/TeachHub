# TeachHub

## What it is

TeachHub helps teachers create, adapt, share, and review lesson playbooks. AI suggestions remain teacher-approved drafts.

## Tech stack

React, Vite, Tailwind CSS, Node.js, Express, MongoDB Atlas, Gemini/Grok APIs, and Cloudinary.

## Run locally

Server:

```sh
cd server
npm install
# Copy .env.example to .env and configure the required values.
npm start
```

Client, in a separate terminal:

```sh
cd client
npm install
# Copy .env.example to .env if the server is not at the default local URL.
npm run dev
```

## Environment variables

Server: `PORT`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`, `AI_PROVIDER`, `AI_API_KEY`, `GEMINI_API_KEY`, `GROK_API_KEY`, `XAI_API_KEY`, `GEMINI_MODEL`, `GROK_MODEL`, `AI_BASE_URL`, `AI_MODEL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.

Client: `VITE_API_URL`.

## Seed demo data

From `server/`, run:

```sh
npm run seed
```

## Deployment

- **Vercel API project:** set the root directory to `server` and the Node.js runtime to 22.12 or newer within Node 22. Vercel deploys the exported Express app as a Function; add `MONGO_URI`, `JWT_SECRET`, and `CLIENT_URL`. Add the AI provider variables if using AI and the Cloudinary variables if using worksheet attachments.
- **Vercel client project:** set the root directory to `client` and set `VITE_API_URL` to the API project's production URL, without a trailing slash.
