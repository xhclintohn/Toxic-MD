<div align="center">


<img src="https://capsule-render.vercel.app/api?type=waving&color=0:075E54,50:128C7E,100:25D366&height=140&section=header&text=Toxic-MD&fontSize=48&fontColor=ffffff&animation=fadeIn&fontAlignY=38" width="100%" alt="Toxic-MD" />

# Toxic MD - WhatsApp Bot

![Node.js](https://img.shields.io/badge/Node.js-20+-brightgreen?style=flat-square&logo=node.js)
![Platform](https://img.shields.io/badge/Platform-WhatsApp-25D366?style=flat-square&logo=whatsapp&logoColor=white)
![Multi-Device](https://img.shields.io/badge/Multi--Device-Supported-blue?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-orange?style=flat-square)
![Status](https://img.shields.io/badge/Status-Active-success?style=flat-square)
![Version](https://img.shields.io/badge/Version-1.2.50-blue?style=flat-square)

**A fast WhatsApp multi-device bot for group control, automation, AI chat, media editing and fun commands.**

<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&size=18&pause=900&color=25D366&center=true&vCenter=true&width=620&lines=Purple+group+status+with+.pstatus;Rich+messages+with+.richmsg;Group+protection+and+automation;Host+your+bot+on+Nyx+Hosting" alt="Toxic-MD features" />


<img src="assets/logo.png" alt="Toxic-MD" width="320" />

[![Changelog](https://img.shields.io/badge/Changelog-View%20all%20versions-blue?style=for-the-badge)](CHANGELOG.md)

</div>

---

Toxic-MD is a WhatsApp bot you run yourself. It manages groups, automates the boring stuff, protects your chats, and comes with a big set of utility and fun commands. It is built on [Toxic Baileys](https://github.com/xhclintohn/Baileys) — a fork of the Baileys WhatsApp Web API — so it stays connected without constant QR scanning.

Every version and what changed in it lives in the [CHANGELOG](CHANGELOG.md).

<details>
<summary>Read this README in your language</summary>

This README is in English by default. Full translations live in the [`Langs/`](Langs) folder:

| Language | Link |
|---|---|
| Swahili | [Read the Swahili (Kiswahili) README](Langs/sw.md) |
| Spanish | [Read the Spanish (Español) README](Langs/es.md) |
| French | [Read the French (Français) README](Langs/fr.md) |
| German | [Read the German (Deutsch) README](Langs/de.md) |
| Portuguese | [Read the Portuguese (Português) README](Langs/pt.md) |
| Arabic | [Read the Arabic (العربية) README](Langs/ar.md) |
| Hindi | [Read the Hindi (हिन्दी) README](Langs/hi.md) |
| Chinese | [Read the Chinese (中文) README](Langs/zh.md) |
| Japanese | [Read the Japanese (日本語) README](Langs/ja.md) |
| Korean | [Read the Korean (한국어) README](Langs/ko.md) |
| Russian | [Read the Russian (Русский) README](Langs/ru.md) |
| Turkish | [Read the Turkish (Türkçe) README](Langs/tr.md) |
| Indonesian | [Read the Indonesian (Bahasa Indonesia) README](Langs/id.md) |
| Hausa | [Read the Hausa README](Langs/ha.md) |
| Yoruba | [Read the Yoruba (Yorùbá) README](Langs/yo.md) |
| Amharic | [Read the Amharic (አማርኛ) README](Langs/am.md) |

Change the bot's reply language anytime with: `.language <code>` (owner only)

</details>

---

## Why Toxic-MD?

| Feature | Details |
|---|---|
| Multi-device support | No constant QR scanning required |
| Fast and stable | Optimized for continuous uptime |
| Easy deployment | Works on any hosting platform |
| Beginner friendly | Simple setup, clear documentation |
| Highly customizable | Flexible prefix, modes, settings and languages |
| AI-powered | Auto AI chat with Groq/Llama |
| Group protection | Anti-link, anti-badword, anti-group-status, anti-delete, view-once recovery and more |
| Anti-DM | `.antidm on` blocks anyone who texts the bot privately (owner/dev/sudo safe) |
| Multi-language | 17 languages supported |
| Auto reports | Daily group stats posted to group status |

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:075E54,100:25D366&height=3&section=header" width="100%" alt="" />

## Deploy the bot

> **Host your bot on Nyx Hosting** - deploy Toxic-MD at [hosting.nyxtechs.net](https://hosting.nyxtechs.net) and pay with M-Pesa, mobile money, card or Google Pay.
>
> [![Host on Nyx Hosting](https://img.shields.io/badge/Host%20on%20Nyx%20Hosting-hosting.nyxtechs.net-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://hosting.nyxtechs.net)

**Step 1 — Fork the repository**

[![Fork Repo](https://img.shields.io/badge/FORK%20REPOSITORY-brightgreen?style=for-the-badge&logo=github)](https://github.com/xhclintohn/Toxic-MD/fork)

**Step 2 — Pair your WhatsApp**

[![Pair WhatsApp](https://img.shields.io/badge/PAIR%20WHATSAPP-blue?style=for-the-badge&logo=whatsapp&logoColor=white)](https://fork.nyxtechs.net)

**Step 3 — Deploy the bot**

[![Deploy Bot](https://img.shields.io/badge/DEPLOY%20BOT-orange?style=for-the-badge&logo=rocket)](https://fork.nyxtechs.net)

### Quick start

1. Visit **https://nyxtechs.net/pairing**
2. Open WhatsApp on your phone
3. Go to **Settings → Linked Devices**
4. Tap **Pair Device** and scan or enter the pairing code

Then set your session ID:

```env
SESSION=YOUR_SESSION_ID
```

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:075E54,100:25D366&height=3&section=header" width="100%" alt="" />

## Features

- `.pstatus` - purple close-friends group status, text or reply to media, `.pstatus all` for every group
- `.richmsg text | code` - Meta AI style rich message with highlighted code, optional table after a second `|`, reply to media or pass a media link for rich image/video/document/audio/sticker

- `.topremium` fixed - reply to a sticker and it comes back as a premium sticker, new alias `.toprem`
- `.otag` / `.ptag` - group admins tag everyone, each person sees their own mention
- Cleaner replies - plain human box style, one clear line

- Quiz games - `.quiz` guess logo, anime, food, flag and word, plus `.family100`, with `.hint` and `.surrender`
- Group attendance - `.mulaiabsen`, `.absen`, `.cekabsen`, `.hapusabsen`
- `.minesweeper` and `.suit` (rock paper scissors vs the bot)
- Did-you-mean command suggestions, off by default - `.on didyoumean`
- True/false stickers for stickerreact when it is on
- `.applemusic` and `.sfile` now take a search name, not just a link
- New `.pixeldrain`, `.wait` (which anime is this screenshot from), `.memegen`, `.igstalk`, `.kusonime`, `.artinama` and `.ayah`
- More fallbacks behind the scenes - wallpaper, TTS, screenshot and chess board images keep working when the first source fails


- Pairing safety - pairing never falls back to the dev number. Type your number in the console or set `PAIRING_NUMBER`; with neither, pairing stops instead of requesting a code for someone else.

- A replaced session (another device took over) now clears itself and re-pairs instead of reconnecting forever
- The pairing prompt no longer crashes in web terminals like Codespaces

- Pairing is a prompt now — no session or a bad session asks for your number in the console, then shows your pairing code clean
- New `.vv2` — reply to a view-once message and it downloads it with that message's own keys, no saved copies
- Set `PAIRING_NUMBER` in your env vars to skip the pairing prompt on servers without a terminal

**Automation**

- Auto read messages, auto view status, auto like status
- Custom auto replies, auto AI chat (Groq/Llama), auto bio
- Auto report (daily group stats)

**Group protection and moderation**

- Anti-link — blocks WhatsApp and external links
- Anti-bad word — deletes/warns/kicks for a bad-word list, extensible per group
- Anti-group status — deletes/warns/kicks non-admins who post a group status
- Anti-bot — detects and removes known bot accounts
- Anti-delete — retrieves deleted messages
- View-once media recovery
- Anti-status mention, anti-foreign, anti-demote and anti-promote
- Welcome and goodbye messages (customizable images/text)
- Auto warn and auto kick system

**Useful tools**

- Sticker maker (image / video / GIF), QR code generator
- Media downloader (YouTube, TikTok, IG, FB, etc.) with automatic proxy fallback
- Profile and group info commands, CDN upload
- Language switcher (17 languages)

**Fun commands**

- Random memes, quotes and facts, mini games
- Sports: live scores, fixtures, results and league tables (EPL, La Liga, KPL, NBA and more)
- AI-style chat commands, media editing (brat, trigger, wanted, wasted, etc.)

**System controls**

- Public / private mode toggle, bot ping and status check
- Restart bot command, menu and help commands
- Time-based greetings, multi-platform update support
- Compact SQLite sessions — one small database file instead of thousands of JSON files

---

## For developers

Toxic-MD runs on [Toxic Baileys](https://github.com/xhclintohn/Baileys). If you want to build your own bot on the same library, here is the connection setup it uses — the same style as the [Toxic Pairing](https://github.com/xdxhclinton3/Toxic-Pairing-XD) site.

<details>
<summary>Connection example (pairing code)</summary>

```js
import makeWASocket, {
  useMultiFileAuthState,
  Browsers,
  makeCacheableSignalKeyStore,
  DisconnectReason,
} from '@whiskeysockets/baileys';
import pino from 'pino';

const { state, saveCreds } = await useMultiFileAuthState('session');

const sock = makeWASocket({
  auth: {
    creds: state.creds,
    keys: makeCacheableSignalKeyStore(state.keys, pino({ level: 'silent' })),
  },
  logger: pino({ level: 'silent' }),
  browser: Browsers.android('Chrome'),
  syncFullHistory: false,
  markOnlineOnConnect: false,
});

sock.ev.on('creds.update', saveCreds);

sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
  if (qr && !state.creds.registered) {
    const code = await sock.requestPairingCode('2547XXXXXXXX');
    console.log('Pairing code:', code);
  }
  if (connection === 'open') console.log('Connected');
  if (connection === 'close') {
    const loggedOut = lastDisconnect?.error?.output?.statusCode === DisconnectReason.loggedOut;
    if (!loggedOut) console.log('Disconnected — reconnecting...');
  }
});
```

</details>

---

## Safety notice

> Using unofficial WhatsApp APIs may violate WhatsApp's Terms of Service. Toxic-MD is a self-hosted project. Use it responsibly.

Best practices:

- Use a secondary WhatsApp number, not your primary (main) one
- Enable two-step verification on your account
- Avoid spamming commands or over-automating activity
- Use private mode to reduce visibility and risk (Toggled with .mode private)

---

## Troubleshooting

| Problem | Solution |
|---|---|
| Session expired | Re-pair your WhatsApp via the pairing link and use the new session ID or Redeploy the bot fresh |
| Bot not responding | Check your server/hosting logs for errors or restart |
| Ban warning received | Reduce automation frequency and switch to private mode |

---

## Credits

Some features were inspired by [nazedev/hitori](https://github.com/nazedev/hitori) (MIT, © 2024 Naze) and [cheekydavy/mbuvi-md](https://github.com/cheekydavy/mbuvi-md), reimplemented in Toxic-MD style.

Quiz games, attendance, minesweeper, suit and the true/false reaction stickers are adapted from [Elaina-MD](https://github.com/KiyoEditz/Elaina-MD) by KiyoEditz / Kiyo-Team Familia (MIT). Logo, anime and food question data adapted from the same repo. Some API fallbacks were also picked from Elaina-MD's plugin list after live testing.

---

## Disclaimer

> All features provided by Toxic-MD are strictly for **educational purposes only**.
> The developer is not responsible for any misuse, account bans, or violations of WhatsApp's policies that may result from using this bot.

---

<div align="center">

**Toxic-MD**

Simple • Powerful • Fast • Multi-Device WhatsApp Bot

*Built by xhclinton*

</div>

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:25D366,50:128C7E,100:075E54&height=110&section=footer&animation=fadeIn" width="100%" alt="" />
