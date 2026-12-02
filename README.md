# ntfy Chat

ntfy Chat is a complete messaging app built on ntfy topics. It runs as a static single page app: index.html holds the markup, assets/css holds the stylesheets by area, assets/js holds the behaviour split by responsibility, and a small service worker pre-caches all of it for offline use. There is no build step, no bundler and no framework. The app includes direct chats, groups, communities, status updates, real time voice and video calls, rich media, privacy controls, storage tools, backup and restore, business tools and a full settings area.

The default transport is the public ntfy.sh server. The server can be changed in Settings, Advanced, URL. The app checks the ntfy health endpoint before saving a new address and then resubscribes every conversation on the new server.

The app opens a WebSocket connection first. If a network blocks that, it falls back to server sent events, then to HTTP polling. This keeps messages arriving on restrictive networks and avoids the cross origin error browsers show when an event stream is blocked. Messages and links that point to a local file URL are ignored, so old device paths cannot break the page.

## Run the app

Open the folder with any static web server. For example, run npx serve . in the project folder and open the address it prints. Do not open index.html as a file URL, because encryption and the service worker need a secure context. HTTPS is required for camera, microphone, notifications and encryption in most browsers. Localhost is treated as secure.

The first run asks for a display name. The app creates an eleven digit number. That number is the ntfy topic for your own channel. Share the number or the invite link with another person, or scan the QR code. A one to one chat uses the other person number as its topic.

## Messaging

Direct messages support reply, edit, forward, pin, star, copy, multi select, bulk delete, mark unread, scheduled sending, reminders, drafts, link previews, text formatting, spoilers, in chat search and message information. Formatting uses asterisks for bold, underscores for italic, tildes for strikethrough, backticks for monospace and double pipes for spoilers. Long messages and large files are split into parts and rebuilt on the other side. Media includes photos, video, files, voice notes and location.

## Message limits and delivery

ntfy accepts a body of about 4 kB, so anything longer is cut into parts. Parts are measured in UTF-8 bytes rather than characters, which matters for emoji, accented text and long lines. The composer shows how many parts a long message will use.

Every part carries a checksum. The receiver notices a part that never arrived, or arrived damaged, and asks the sender for exactly those parts, up to four times. The sender keeps its parts for fifteen minutes, so one dropped ntfy message no longer loses the whole text or file. If every retry fails the conversation shows an incomplete card with a button that asks again, instead of dropping the message silently. A failed outgoing message keeps a Retry button that resends the cached parts.

Oversized control messages, such as an edit of a very long message, are split and rebuilt the same way. A 413 from ntfy makes the sender halve its part size, retry, and remember the size that worked. Each message shows sent, delivered and read state when the other side permits receipts.

Drafts are saved as you type and restored when you reopen a chat. Scheduled messages send while the app is open. A message reminder creates a local notification at the chosen time. Link previews fetch a title and image for the first link in a message and can be disabled in Settings, Advanced.

## Sending pace and the daily allowance

ntfy.sh counts every published message against the visitor's IP address, not against a topic or a device: 250 messages in a rolling 24 hours, with a short burst allowance. A busy, shared or corporate address may already have spent part of it, and the app cannot see that. Because a burst of fifty messages looks the same to the server as an attack, the app now paces itself before ntfy has to refuse.

The pace guard runs entirely in the browser and keeps its ledger in localStorage, so reloading the page does not hand back an allowance that has already been spent. Twenty sends are allowed back to back, then one more every four seconds, which keeps the app inside the server's own bucket of sixty requests refilled one at a time every five seconds. On ntfy.sh there is also a 250 message ceiling for the rolling day; on a self hosted server the daily ceiling is left off, because that server sets its own limits. The ceiling is only reached by bulk sending: a normal day of conversation stays far below it.

Background traffic is counted against the day but does not use a send token: typing indicators, seen receipts, link previews, call signalling and the parts of a long message or a file. Without that split, one call or one minute of typing would block real messages. When the person is going too fast the app says so with the wait, and the composer keeps the text that was typed, so a slow down never costs a message. Below fifty messages left the composer shows the remaining count, and a failed send keeps its Retry button.

Calls use the same topic for signalling, so a call costs messages: a one to one call is usually ten to thirty, a group call more. The allowance covers text and calls together, which is why the composer warns when it is getting thin.

## Privacy and security

One to one chats derive an AES GCM key from an ECDH key pair on each device. The key exchange happens automatically when both devices are online. Text, photos, voice notes, locations and call signalling are sealed before they reach the server. A safety number can be compared in Settings, Privacy. Vault Lock can protect an individual message or attachment with a passcode.

### Group encryption

A group has no second device to run ECDH with, so it gets one random 256 bit AES GCM key instead, created on the device that turns encryption on. Groups made in the app start encrypted.

The key travels in the group invite link as `&key=` and in the group QR code, which is the only place it is written down. It is never posted to the topic. New messages, photos, voice notes, locations, polls and edits are sealed with it, so the ntfy server, and anybody holding only the eleven digit number, see ciphertext.

The group info page has an Encryption card: it shows the status, a fingerprint to compare with another member, the key on its own, the encrypted invite link, and buttons to turn encryption on, paste a key somebody sent another way, or replace the key. A group joined by typing only the number has no key and stays open, and the app says so instead of pretending. Typing indicators, seen receipts, reactions and deletes are not sealed, because they carry no message text.

Privacy controls include disappearing messages, view once media, chat lock, hidden chats, block and report, last seen, online status, read receipts, typing indicator, profile photo visibility, about visibility and status visibility. Security alerts record account and privacy changes. Active sessions can be reviewed and other session records can be logged out. The session list is stored on this device, because ntfy has no account server.

Disappearing messages remove content from this app after the timer. Copies already delivered to the server or another device are outside the control of this app. View once media is removed from the app after it is opened.

## Groups

Groups support a name, description, profile photo, admin roles, admin permission management, member permissions, invite links, QR invitations, join requests, join approval, member removal, ownership transfer, announcement mode, mentions, message pinning, polls, events, mute controls and member search. A group invite link can be shared from the group information page. The person who opens the link sends a join request, and an admin can approve or deny it. Only admins can post when announcement mode is enabled. Poll votes and event replies are delivered as control messages on the same topic.

## Status

Status updates support text, photo, video, GIF and voice, with captions, reactions, replies, viewers, view counts, privacy, audience exclusions, muting, resharing, drafts and automatic expiry after twenty four hours. Status metadata is sent to each direct chat and to group chats. Media is stored locally and the other side receives the caption and type, because a full media broadcast would exceed the ntfy message size limit. Status reactions and viewer receipts return over the same topic.

## Communities

A community can contain several groups, an announcement group, a description, a photo, administrators, an invite link, membership tools, community wide announcements and notification settings. Creating a community also creates an announcement group. The announcement composer sends the message to every group in the community.

## Chat organisation

Chats can be pinned, archived, restored, sorted, filtered by folder, marked as favourites and marked unread. The sidebar has filters for all chats, unread chats, favourites, groups and archived chats, plus any custom folders. Starred messages have their own page. Saved messages can use your own channel. Every chat can have its own wallpaper, colour, mute state, notification mode, tone and disappearing timer. Desktop shortcuts include Control or Command and K for search, Control or Command and comma for settings, Control or Command and N for a new chat, Control or Command and F for in chat search, Alt and the arrow keys for chat navigation and Escape to close a panel.

## Contacts

Contacts are stored on this device. A contact can have a name, number, label, favourite flag and block state. The contact page shows a profile, QR code, message button, call buttons, sharing and removal. Contacts can be exported and imported as JSON. The sync from chats action adds unknown chat participants to the contact list. Blocked contacts are listed in Contacts and in Privacy.

## QR codes and scanning

Every number can be shared as a QR code: your own from the join screen, Settings, Profile or the header, a contact's from their page, and a group invite. The code is drawn on this device with the bundled encoder in vendor/qr, so it renders offline and no QR image service is ever asked for the number. The code carries the join link and the display name, so scanning it adds the person under their name instead of "Chat 12345678901".

Scanning works from the live camera or from a photo. Where the browser has a native barcode detector (Chrome, Edge, Android) that is used first; everywhere else, including Safari on iPhone and Firefox, the bundled jsQR decoder reads the camera frames. Use a photo instead decodes a screenshot when there is no usable camera. Typing the eleven digits by hand still works in the add chat dialog, the scanner and the join screen, so the QR code is always optional.

## Notifications

Notifications support per chat settings, per chat tones, timed mute, quiet hours, Do Not Disturb, mention only mode, preview privacy and notification history. Browser notifications work while the app is running. Notification grouping uses one tag per chat. Sound patterns are generated with the Web Audio API and do not need extra files.

## Storage and backups

The storage page shows total use, use per conversation and media size. Media can be managed per chat, cleared from the cache, downloaded on demand or limited by size. Automatic media download, a download limit and a low data mode are available. Standard JSON backup and restore use the original app format. Encrypted backups use AES GCM with a passcode. A single conversation can be exported as text. A device snapshot can be sent to your own channel to move history to another device. Diagnostics export contains settings and counts but no message text.

## Calls

Calls use WebRTC with the ntfy topic as the signalling channel. One to one voice and video calls, group voice calls and group video calls are supported. A call has mute, camera control, screen sharing, participant management, quality indicators, reconnect handling, permission checks and privacy controls. Video quality can be set to low, automatic or high. Call history appears in the Calls page and in the conversation. The call screen uses public STUN servers. A TURN server is not included, so a very restrictive network may prevent a direct media path.

## Stickers and GIF

Sticker packs, custom sticker upload, animated GIF search, sticker favourites, sticker search and pack sharing are included. Custom stickers and avatars are stored on this device. GIF search uses a public GIF service and needs a network connection. Emoji stickers are sent as messages with a sticker marker, so the other side renders them at sticker size.

## Platform and usability

The app includes a web app manifest, installable PWA icons, an offline app shell, an offline banner, retry of failed text messages, keyboard shortcuts, screen reader labels, font scaling, language selection for the main interface, connection indicators, update notices, a help centre and a feedback action. Multi device history can be moved with a backup file or a snapshot sent to your own channel. Language support covers English, Spanish, French and German labels for the main areas. Font scaling ranges from small to larger.

## Business tools

Business mode adds a business name, description, opening times, open days, a verified mark, a product catalogue, product sharing, automated greeting and away messages, quick replies, customer labels and local statistics. Greetings and away replies are limited to one per contact in twelve hours. Quick replies can be inserted from the composer.

## Settings and advanced server

The settings area is a full page with sections for Profile, Privacy, Chats, Notifications, Storage and data, Calls and video, Stickers and GIF, Business, Advanced and About. The Advanced section contains the ntfy server address.

To change the server, open Settings, Advanced, enter an address such as https://ntfy.example.com, then press Test and save. The app requests the ntfy health endpoint at /v1/health. A valid ntfy server answers with a healthy flag. After a successful test the address is stored, every conversation is resubscribed and new messages use the new server. The Reset to ntfy.sh button returns to the public server. The server address must use HTTPS when the app is served over HTTPS.

The Advanced section also has link preview control, transport state, encryption state, diagnostics export, keyboard shortcut notes, a new number action and a reset action.

### Experimental relay

Settings, Advanced also has an Experimental relay card, off by default, with the base URL of a small file vault service and a Test and save button. With the switch on, each outgoing message and control body is uploaded to the vault as one JSON file and the app lists the vault every few seconds for new files, feeding them into the same inbound handler ntfy events use. Text, replies, edits, receipts and the key exchange therefore work over the relay. Typing indicators, presence and link previews stay off the relay because they are chatter rather than messages.

The default base is https://woodoo-cloud-node-vault.base44.app, which answers /health, /upload, /files, /files/{id} and DELETE /files/{id} with CORS open. The matching preview host preview--woodoo-cloud-node-vault.base44.app is behind base44 preview sign in and cannot be called from another origin. The relay is a test: delivery waits for the next poll, files stay on the service until deleted, and the service can read anything the chat has not encrypted.

## Project layout

The project is plain static files, so any static web server can host it and any editor can change it. Reload the page to see an edit; nothing has to be built.

```
index.html               app shell and markup: sidebar, conversation, dialogs, settings
manifest.json            installable app metadata, start URL and icons
sw.js                    offline shell that pre-caches every script and stylesheet
favicon.ico              browser icon
assets/
  css/
    base.css             design tokens, reset, typography
    layout.css           app shell, sidebar, chat list, conversation column
    messages.css         bubbles, quotes, reactions, media cards
    composer.css         input bar, attachments, recording state
    ui.css               buttons, switches, cards, modals, lightbox, toast
    screens.css          join screen and both call screens
    responsive.css       size ladder from wide desktop to tiny phones, landscape
                         phones, touch targets, call telemetry, in-app dialogs
    call.css             call screen styles
  js/
    core.js              globals, stored state, helpers, chat records
    transport.js         ntfy URLs, sending pace guard, control messages, publish path
    persistence.js       IndexedDB history that outlives localStorage
    crypto.js            ECDH key pairs and AES-GCM sealing
    connection.js        SSE and WebSocket subscriptions, incoming dispatch
    messages.js          text, parts, attachments, media, composer hint
    audio.js             microphone capture, resampling, shared audio context
    voice.js             ntfy based voice calls, ringtone, ringback, call telemetry
    qr.js                local QR drawing, camera and photo scanning
    main.js              event wiring, theme, shortcuts, startup
    app.js               app layer: settings, navigation, status, groups,
                         communities, WebRTC calls, business tools
    call.js              call screen behaviour
  img/                   app icons
  audio/                 ringtone
vendor/qr/               bundled QR encoder and scanner (third party)
```

The stylesheets and scripts are plain classic files, not modules, so they load in the order the page lists them and share the page's global scope exactly as the old single file did. That order matters: core.js defines the state and helpers every later file uses, and main.js runs the startup wiring, so new files belong between them rather than after main.js. Rather than the original one 480 kB page, index.html is now about 27 kB of markup.

## Privacy limits

The ntfy server sees topic names, message timing, message sizes and encrypted payloads. It does not see the plaintext of a one to one chat once keys are exchanged. Group topics are shared secrets and should only be given to trusted people. Status media is stored on the device that created it. Session management and business statistics are local records, not server side account features. Call media travels directly between browsers when a path is available, and the ntfy server only carries signalling.

## Licence and origin

The project started from XPDevs Messaging and keeps the same no-build, static-files approach. The app contains no AI features and sends no analytics.
