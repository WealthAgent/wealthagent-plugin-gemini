# WealthAgent for Gemini

**Preview · You can install the workflows in Gemini CLI or Google Antigravity.
Customer connections to WealthAgent are currently unavailable.**

Explore how your saved Canadian retirement plan covers spending over time.
Compare a saved scenario with your base plan to see which years change
and by how much.

## Questions to try when connected

- Which years show a cash shortfall in the first ten years of my plan?
- How do projected taxes change in the year I retire?
- Compare withdrawals by account type in my base plan and my saved Earlier Retirement scenario.
- Does my last stress test reflect the latest changes to my plan?
- What are my projected estate taxes in today’s dollars?

The seven workflows cover plan details, scenario comparisons, cash flow,
taxes, withdrawals, saved stress tests and estate projections.
[See what each tool can read](skills/wealthagent-retirement-plans/references/tools.md).

## Install the preview

Choose the command for the app you use. Review the requested permissions
before installing. These commands install the workflows locally and give
the app no access to your plans.

**Gemini CLI**

```sh
gemini extensions install https://github.com/WealthAgent/wealthagent-plugin-gemini
```

**Google Antigravity CLI**

```sh
agy plugin install https://github.com/WealthAgent/wealthagent-plugin-gemini
```

This preview does not add a connected app to Gemini on the web or mobile.

## Access and privacy

WealthAgent is available to residents of Canada outside Quebec who have
reached the age of majority in their province or territory. You need
WealthAgent Plus or Premium. Premium also includes access to saved
recommendations and scenario changes. Google’s own terms and charges may apply.

When access becomes available, open **Manage account → Connections** in
WealthAgent. Review the disclosure for the app you’re using, enable it and
sign in with the same account in the app. If the app is missing, you cannot
connect yet. Never paste passwords, tokens or financial records into chat.

The app can request information from `https://mcp.wealthagent.ca` and
receive display names, household details, balances and projections.
Consent covers current and future plans and scenarios. For a shared plan,
both you and the plan owner must enable the same app. This also lets eligible
collaborators use that app with plans you share. Review
[Google’s privacy policy](https://policies.google.com/privacy) and the data
settings for your account before connecting.

Turn the app off in **Connections** to stop future access through your account
and to plans you own. Disconnect it in the app too. This cannot recall data
already shared.

## Limits

Access is read-only. The connection cannot edit plans, create scenarios,
start stress tests, generate recommendations, trade or take payments.
Forecasts are estimates based on saved assumptions. WealthAgent provides
self-directed retirement modelling software and does not provide financial,
investment, tax or legal advice.

[WealthAgent](https://wealthagent.ca/en-ca/) · [Support](https://wealthagent.ca/en-ca/contact/) · [Privacy](https://wealthagent.ca/privacy-policy/) · [Terms](https://wealthagent.ca/terms-of-service/)

Copyright WealthAgent Inc. All rights reserved. The plugin and brand assets are proprietary.
