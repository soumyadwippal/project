# Farmer Value (MERN)
Setup:
1. `cd server && cp .env.example .env` (set MONGO_URI, JWT_SECRET) `&& npm i && npm run dev`
2. `cd client && npm i && npm run dev` -> http://localhost:5173
Dev mode: if SMTP/Twilio keys are empty, OTPs print in the server console.
Prices: run `curl -X POST localhost:5000/api/prices/refresh` once to test the scraper. Check selectors in server/scraper.js against the live page and the site's terms of use.
