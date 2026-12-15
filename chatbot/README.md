# Nafter sales chatbot

A chat window on every page (`../chatbot.js`, `../chatbot.css`) and a PHP backend (`chat.php`).

## Two modes

Set `'mode'` in `chat-config.local.php`:

| Mode | How it answers | Needs |
|---|---|---|
| `search` (default) | Searches `nafter-knowledge.txt` and shows the best matching topic, with related-topic buttons | Nothing (free) |
| `ai` | Claude writes answers using `nafter-knowledge.txt` | Anthropic API key + `composer install` |

Both modes collect leads (name + email/phone): the lead is emailed to `lead_email` and saved in `data/leads.csv`.
If `ai` is set but the key or `vendor/` is missing, the bot falls back to `search` mode.

## Update what the bot knows

Edit `nafter-knowledge.txt`. Each topic is:

```
## Topic title
Link: https://nafter.in/page.html
Keywords: other words customers might type, comma separated
The answer shown to the customer (short, 3-8 lines).
```

Changes apply immediately, with no restart needed. If a question finds the wrong topic, add the customer's words to the right
topic's `Keywords:` line.

## Set up on the server (cPanel)

1. Upload the site, including this `chatbot/` folder.
2. Copy `chat-config.local.php.example` to `chat-config.local.php` and set `lead_email`. Never commit this file.
3. Search mode works as-is. For AI mode, also run `composer install --no-dev` in this folder (cPanel > Terminal, or
   upload a `vendor/` folder built on another computer), add the API key, and set `'mode' => 'ai'`.
4. Test: ask a question, then share a test name and email and check that the lead email arrives.

## Settings (top of `chat.php`)

- `SEARCH_MIN_SCORE`: how sure search must be before answering (higher = fewer, safer answers).
- `CHAT_MODEL`, `CHAT_EFFORT`: AI mode model and effort.
- `CHAT_MAX_TURNS`, `CHAT_IP_LIMIT_PER_HOUR`: abuse limits.

`.htaccess` blocks web access to everything here except `chat.php` (config, knowledge file, leads, vendor code).
