---
title: AI Assistant settings
summary: Choose the AI provider and model, save its key safely, set limits, and test the connection. Owners only.
keywords: ai, assistant, advisor, api key, model, provider, openai, claude, gemini, deepseek, openrouter, limit, tokens, test connection
order: 5
access: /settings/ai
---
**AI Assistant** is where the Owner chooses which AI model will advise the company. **Who can open it:** Owner only. Managers and everyone else get "You don't have access".

## Before you start
You need an account with an AI provider and an **API key** (a long secret code). The page tells you where to get one for the provider you pick. On the server, the variable `AI_KEY_SECRET` must be set (at least 32 random characters); without it the key cannot be saved and the page says so.

## Set it up
1. Choose the **Provider** (Anthropic, OpenAI, Google, xAI, Mistral, Moonshot, DeepSeek, OpenRouter or **Other (OpenAI-compatible endpoint)**).
2. Type or pick the **Model**. **Refresh models** asks the provider for its list, using the key you already saved.
3. Paste the **API key**. It is stored encrypted and never shown again; only the last 4 characters appear ("Saved key ending in ..."). Leave the box empty to keep the saved key.
4. For **Other**, also enter the **Endpoint address** (must start with https://).
5. Press **Save and test the connection**. A green message means the provider answered; a red one tells you why (key rejected, unknown model, no credit, no answer in time).

## Other settings
- **Answer language**, **Creativity (0–2)** (keep it low for business figures) and **Longest answer (tokens)**.
- **Time limit (seconds)**: how long to wait for the provider (10–300).
- **Daily limit (whole company)** and **Hourly limit per person**: protect you from surprise bills.
- **Who can use the assistant**: tick the roles. Owner is always included. Drivers can never use it. Each person only gets answers from data their own role may see.
- **Instructions for the assistant**: the rules it follows. **Reset to the recommended instructions** puts the original text back.

## Chat
Once a key is saved and your role is ticked, people open **AI Advisor** in the sidebar. See [AI Advisor](help:getting-started/ai-advisor).

## Remove a key
Press **Remove the saved key for ...** and confirm. The assistant stops working with that provider until a new key is pasted.

## Usage
The four boxes at the top show questions in the last 24 hours and 30 days, failed requests and tokens used.

## Safety
Keys, and anything else secret, are never written to the [Activity Log](help:account-and-settings/activity-log); it only says that settings were saved or a key was set or removed.

## Related
- [Users and roles](help:account-and-settings/users-and-roles)
