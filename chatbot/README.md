# Nafter sales chatbot (Phase 1)

A chat window on every page (`../chatbot.js`, `../chatbot.css`) and a PHP backend (`chat.php`). The backend
answers with Claude, using `../llms.txt` and `../llms-full.txt` as its company knowledge. When a visitor shares
their details, it emails the lead to the sales team and saves a copy in `data/leads.csv`.

## Set up on the server (cPanel)

1. Upload the site as usual, including this `chatbot/` folder.
2. Install the PHP libraries in this folder (needs PHP 8.1+):
   - cPanel > Terminal: `cd public_html/chatbot && composer install --no-dev`
   - No terminal? Run `composer install --no-dev` on any computer with PHP + Composer, then upload the `vendor/` folder.
3. Copy `chat-config.local.php.example` to `chat-config.local.php` and put the Anthropic API key in it
   (create one at https://platform.claude.com > API keys). Never commit this file.
4. Open the site, click **Chat with us**, and test a question plus a lead ("I want a demo of Nafter EMS, I'm Ravi, ravi@example.com").

## Update what the bot knows

Edit `../llms.txt` / `../llms-full.txt`. The bot reads them on every message, so changes apply immediately.

## Settings (top of `chat.php`)

- `CHAT_MODEL`, `CHAT_EFFORT`: which Claude model and how hard it thinks.
- `CHAT_MAX_TURNS`, `CHAT_IP_LIMIT_PER_HOUR`: abuse and cost limits.
- Lead email address: `lead_email` in `chat-config.local.php`.

`.htaccess` here blocks web access to everything except `chat.php` (config, leads, vendor code).
