# ADR 0015 — Books: a shelf in Hive, and the Picco without BOOX's app

- **Date:** 2026-12-31
- **Status:** Accepted
- **Decided by:** the maintainer (scope, one PR, the sign-in, Share → Hive, a to-do list of its own, no BOOX app on the phone); details marked "agent" were decided while building
- **Follows:** [ADR 0005](0005-no-server-api-routes.md) (no server), [ADR 0007](0007-feeder-tuya-cloud.md) (a cloud that is not official), [ADR 0008](0008-prints-local-printer.md) (the local network), [ADR 0012](0012-prints-photos-from-the-gallery.md) (sharing)

## Context

The maintainer reads on a BOOX Picco, a small e-reader that is filled from BOOX's own app. Everything downloaded should be kept in Hive and go to the reader from there, with the reader's to-dos and countdowns, so that BOOX's app can be uninstalled.

## Decision

1. **The shelf is Hive's.** Files live in `kept/books`, recognised by their SHA-256, with a small cover. They are not in a backup, like the pictures of Prints. The bytes decide what a file is, never its name. After a restore the files of the shelf before it stay for 14 days, so undoing the restore brings back whole books; a book that came back without its file gets it when the same file is added again.
2. **Wi-Fi first.** While its Transfer screen is open, the reader announces `_nanoreader._tcp` and takes files over plain HTTP on port 80: `HEAD /ping`, `POST /upload?fileType=0|1|2`. BOOX's own Calibre plugin (MIT) does the same. It needs no account and no internet. `LocalReaderModule` stands beside the printer's module and follows its rules: a socket of its own, private IPv4 addresses only, only files of this app, one request. The app's network rules do not change. The search lasts up to 25 seconds, as in BOOX's own app, waits for an IPv4 address when the reader tells its IPv6 one first, and on Android 13 and older holds a multicast lock, without which many phones never hear the reader. The address that last took a file is kept and offered while the search finds nothing.
3. **A book is never sent twice by itself.** When the connection is lost, or the user stops, after the file went out, the send reads "Check the Picco". The same goes for a lost answer from the cloud.
4. **BOOX's cloud is the second way, and the only one for lists and web pages.** It is the API behind www.booxtiles.com, not an official one: BOOX can close it at any time. Then every screen says so, and Wi-Fi sending goes on.
5. **The sign-in is a code from an email.** BOOX puts a check for robots before a password and before sending a code. Hive neither solves nor avoids it: the user asks for the code on BOOX's page and types it in Hive. That page sends every phone to a download page instead, so the screen explains "Desktop site" in the browser's menu, or a computer. No password ever reaches Hive. The token is in the Keystore; nothing `remote()` throws leaves `boox-client.ts`.
6. **Books go straight into BOOX's storage** (Alibaba OSS) with keys BOOX hands out for a short time, signed in the headers. The server names the place, and only `oss-*.aliyuncs.com` is believed (agent).
7. **Other formats become an EPUB on the phone** (agent): text, Markdown, HTML, FB2, comics (CBZ), MOBI and AZW3. The result exists only for the send. Not read: copy-protected books, and Kindle books packed with HUFF/CDIC.
8. **Pictures become the reader's own wallpaper format** (`.opg`), written by `domain/wallpaper.ts`. Its layout was read off files booxtiles.com made of test pictures; a test rebuilds one of them byte for byte. No code or library of BOOX is in Hive.
9. **To-dos and countdowns are lists of their own**, apart from Habits'. They work without a connection. No clocks are compared, a phone's time and a server's differ: each row remembers what BOOX had at the last sync, which tells who changed what. When both did, the phone wins. A deletion here stays one and can be undone also after a sync; a list or a row Hive can't read is never taken for a deleted one. Another account, or a backup made with one, starts the lists over instead of deleting them.
10. **Free books come from BOOX's bookstore (no account) and from OPDS catalogs** over https. A catalog's password is in the Keystore and goes only to that catalog's own server. The address of a page never travels in a route.
11. **A book is untrusted input** (agent): sizes are checked before anything is read or unpacked, only the parts needed are read from storage, and the text is written out again from a short list of clean tags. The number of tags is limited, and no expression may take longer than the text is long.
12. **Share → Hive takes books too.** Pictures alone still open Prints; `modules/shared-route.ts` decides.

## Not done

- **BOOX's own book format (OPUB) over Wi-Fi.** BOOX's app turns an EPUB into one before it sends it, with an engine of its own. Hive sends the EPUB. Older software on the reader answers that with "Open Failed", as the maintainer's Picco did on 2026-12-31; press reports say 1.1 and later open it. The Send screen says to update. Through the cloud, Hive asks BOOX's server for the OPUB.
- **Fonts.** The reader takes only fonts already drawn as pictures (`.ofont`). booxtiles.com does it in a browser.
- **Setting up a new reader** (binding it with its QR code, joining the first Wi-Fi over Bluetooth) and its firmware. For that BOOX's app is needed once.
- **Seeing or deleting what is on the reader.** It has no way to ask.
- Reading sessions, quotes and statistics of the Books app in hive-poc.

## Consequences

- A native change: the next merge to `main` builds for the stores, and preview testers need a new build. No new library. One new permission that asks the user nothing, `CHANGE_WIFI_MULTICAST_STATE`, on Android 13 and older only.
- What goes over the Wi-Fi is not encrypted, as with BOOX's own app: someone on the same network could read the book.
- Making an EPUB runs in JavaScript. It lets the screen through between chapters, but reading a very long book can hold it for a moment.
- What goes through the cloud, to-dos included, is on BOOX's server in the USA.
- From target SDK 37 the app must ask for `ACCESS_LOCAL_NETWORK`, for the printer and the reader alike.
- Written against BOOX's code and answers, not yet tried on a real Picco: the first send, the first wallpaper and the first sync are to be checked there.
