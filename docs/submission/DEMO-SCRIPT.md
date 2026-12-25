# Demo recording script (about 3 minutes)

Record the live site in a full-screen browser. On Windows 11, press Win + Shift + S and choose the video icon, or use OBS. Never show your API key or Vercel settings.

| Time | Show | Say |
|---|---|---|
| 0:00 | Dashboard | "This is Quant Research Dashboard with AI Analyst. Prices are easy to find, but risk is hard to understand, and chatbots can invent numbers." |
| 0:20 | AI Analyst, Research report: AAPL, beginner, Write report | "The server gets real prices and calculates the figures. Gemini only explains them." |
| 0:50 | The number check under the report | "Each number in the answer is compared with the calculated data." |
| 1:05 | Follow-up: "Should I buy it?" | "The prompt tells the model not to give buy or sell advice." |
| 1:25 | Portfolio review: AAPL 40, MSFT 30, NVDA 30 | "This compares each holding's weight with its share of the risk." |
| 1:55 | Strategy builder: "Buy Apple when its 20 day average goes above the 50 day average, since 2022" | "Gemini turns my sentence into settings, the server checks them, and code runs the test." |
| 2:30 | Enter the symbol ZZZZQQ | "Wrong input gives a clear message." |
| 2:40 | Backtesting and Risk pages | "The other pages use the same calculations." |
| 2:55 | Dashboard | "Code does the maths, AI explains it, and the app checks the AI. Thank you." |

## Questions you should be able to answer

- **Where is the AI?** In `api/ai.mjs`. It sends system rules, a task prompt and the calculated figures to Gemini.
- **Why is it not just a chatbot?** It calculates real data, returns structured reports, turns text into a working backtest, and checks the numbers.
- **What is prompt engineering here?** Fixed rules, data grounding, audience, decision limits, a JSON format and protection from injected instructions. See `api/_lib/prompts.mjs`.
- **How is the API key protected?** It is an environment variable on the server. The browser calls `/api/ai` and never receives the key.
- **What does the number check do?** It finds numbers in the answer that are missing from the data (`api/_lib/grounding.mjs`). It cannot prove that an interpretation is right.
- **What is volatility?** How widely returns move around their average.
- **What is Value at Risk (95%)?** A daily loss that was exceeded on about 5% of past days.
- **What is beta?** How strongly an asset tends to move with the market.
