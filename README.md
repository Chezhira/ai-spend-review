# SpendLens — AI spend review

[Open the live demo](https://chezhira.github.io/ai-spend-review/) · [Finance rules](src/finance.js) · [AI Connect test](test/connect.test.js)

An AI provider invoices **$1,300** against a **$1,000** budget. How much is higher usage, and what should Procurement query before payment? SpendLens checks a fictional invoice against usage, contract rates and a credit note. [TensorPass AI Connect](https://github.com/tensorpass/aiconnect) helps the reviewer draft a supplier query or an operations update. The reviewer controls the final wording.

## Try it in two minutes

1. Open **Exceptions** and expand L2 and L3. The $70 rate difference and $50 fee need evidence. Download **Export CSV** to see each exception and its owner.
2. Select **Draft supplier query** and inspect the request. Connect AI Wallet or OpenRouter and choose **Generate draft**, or use the labelled local template with no account. Review, edit, copy or discard the result. The app sends no emails and releases no payments.
3. Switch to **Corrected invoice**. The extra $120 disappears, but the invoice is still $180 over budget. Draft an operations update to explain why.
4. Try **Missing rate card**, **Duplicate line** and **Header mismatch**. Each blocks the calculation, export and drafting controls.

## Reconciliation

All data is synthetic. The demonstration covers one supplier, model, month and currency, whole millions of tokens, one line per charge type, one agreed rate per token type and one service credit. These are illustrative prices, unrelated to TensorPass billing.

| November 2026, USD | Evidence | Supported | Billed | Open |
| --- | --- | ---: | ---: | ---: |
| L1 input | U1 usage of 250M × R1 rate of $2/M | $500 | $500 | $0 |
| L2 output | U1 usage of 70M × R1 rate of $10/M, billed at $11/M | $700 | $770 | $70 |
| L3 platform fee | No fee schedule on file | $0 | $50 | $50 |
| L4 service credit | C1 applied once | −$20 | −$20 | $0 |
| **INV-11** | | **$1,180** | **$1,300** | **$120** |

Budget B1 covers 200M input and 60M output tokens at the contracted rates. Extra input and output add $100 each. The $20 credit reduces the supported variance to $180. Add $120 in unresolved items to get the full $300 overrun. Missing evidence does not prove an overcharge. Any unresolved line keeps the entire invoice on hold, even if differences offset. The corrected scenario requires controller review.

## Where AI Connect fits

The browser calculates amounts in integer cents and checks two independent totals. AI drafts text only. The React integration in [main.jsx](src/main.jsx) uses AiConnectProvider, ConnectButton and useAiChat. Each generation resets the conversation before sending the displayed request. AI Connect adds its standard safety instructions. The provider receives the draft request and those instructions. The demo sends no raw invoices or bank data. No accounting tools, uploads or backend are connected.

The SDK handles account connection and can keep account state in the browser. Use your own trusted browser and disconnect after use. Provider usage limits and charges may apply. The local template never calls a model. This version supports AI Wallet and OpenRouter without a developer site key. Free guest answers and TensorPass plan sign-in require a registered site key.

I opened [AI Connect issue #220](https://github.com/tensorpass/aiconnect/issues/220) about recovering from an empty OpenRouter balance. TensorPass merged [PR #349](https://github.com/tensorpass/aiconnect/pull/349). In SpendLens the reviewer can retry, open the OpenRouter credit page or change web accounts. Wallet users get a prompt to check their wallet. The calculation and export still work if AI is unavailable.

## Development

Use Node.js 24 and npm. In the repository directory run:

```sh
npm ci
npm test
npm run dev
```

Open the URL Vite prints. For a production build run `npm run build` followed by `npm run preview`. To enable guest answers register your own host using [TensorPass site keys](https://plan.tensorpass.app/sites). Put the **public** site key in `VITE_TENSORPASS_SITE_KEY` in .env.local or a GitHub Actions repository variable and rebuild. Never use a private provider key in the frontend.

The test suite covers calculations, malformed inputs, offsets, export, request contents and recovery. The integration test runs the real SDK with a simulated wallet in jsdom. It checks retry, a deliberately inaccurate answer, discard, and isolation between requests. It makes no paid model calls. A live provider response requires a separate account test.

**Author** [Zahidah Chezhira Murira](https://github.com/Chezhira)
