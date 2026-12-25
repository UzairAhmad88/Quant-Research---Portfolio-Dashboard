# Submission checklist (deadline: 28 December 2026)

## Finish the app
- [ ] Create a free key at https://aistudio.google.com/apikey
- [ ] Vercel: project > Settings > Environment Variables > add `GEMINI_API_KEY`
- [ ] Put the same key in `.env.local` in the project folder (`GEMINI_API_KEY=...`) for local testing. Git ignores this file.
- [ ] Commit and push the new version, so Vercel deploys it
- [ ] Open `/api/ai` on the live site. It must show `"configured":true`
- [ ] Test all three AI Analyst tabs on the live site

## Finish the documentation
- [ ] Fill in `details.json`: full name, registration number, LinkedIn link
- [ ] Record the results of tests 11 to 16 in `build.mjs`
- [ ] Add `ai-report.png`, `ai-portfolio.png` and `ai-strategy.png` to `screenshots/`
- [ ] Run `node docs/submission/build.mjs`. No yellow placeholders may remain
- [ ] Correct the tools list if you used others, such as Google Antigravity

## Publish and submit
- [ ] Record the demonstration (`DEMO-SCRIPT.md`)
- [ ] Publish the LinkedIn post (`LINKEDIN-POST.md`), visible to anyone
- [ ] Open the app and the post in a private browser window to confirm both are public
- [ ] Google Classroom: documentation PDF, app link, LinkedIn link
- [ ] Print the PDF and hand in the hard copy
- [ ] Practise the questions in `DEMO-SCRIPT.md`
