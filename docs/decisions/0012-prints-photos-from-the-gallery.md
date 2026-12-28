# ADR 0012 — Prints: photos from the photo picker, and shared from other apps

- **Date:** 2026-12-28
- **Status:** Accepted
- **Decided by:** the maintainer (the photo app beside Files, Share → Hive opens the editor first, the new dependency); details marked "agent" were decided while building

## Context

Prints opened photos through `expo-file-system`, which on Android can only open Files. Photos are in the photo app: people look for them there, and want to send them to Hive from there.

## Decision

1. **`expo-image-picker` opens the phone's own photo picker.** It needs no permission: Hive gets only what the user taps. Files stays as the second choice, for pictures that are not in the photo library.
2. **Hive is in the share menu for pictures, on Android only,** like printing. `expo-sharing`, which was in the app already, receives them. An iOS share extension waits until Prints can print there.
3. **Shared photos open the editor, never the printer.** Nothing is printed until the user presses Print.
4. **Every share has a route of its own,** `/prints/shared/<id>` (agent). A link to a route that is open already gives that screen new params, so with `/prints/edit` an unfinished sheet would get the new photos. Now it stays open under the new one.
5. **The route carries an id, the photos wait in memory** (agent). Only `content://` addresses of pictures are taken: a path could point at Hive's own files.
6. **Shared photos are looked for whenever Hive comes to the front** (agent), in `prints/startup-sync.tsx`, not only when a link tells of them. `expo-sharing` looks its link up by name in Android's resources, and release builds delete what nobody refers to: a share to an open Hive only brought it to the front (seen on an emulator, 2026-12-28; a development build has the link). Keeping the resource would need a new build; this does not.
7. **`+native-intent` asks for shared photos at every start,** not only when the link says so (agent). When Android closed Hive in the background, a share starts it again without the link.
8. **After the print, a shared sheet leads to Prints and not back** (agent): back is outside Prints, where nobody sees how the print goes.

## Consequences

- A native change: it needs a store release and a new development build. No new permission.
- `cameraPermission: false` in the options of `expo-image-picker` would take the camera from Wallet too.
- Receiving is marked experimental in `expo-sharing`: check it at every SDK upgrade.
- Hive is also offered when Hive itself shares a picture.
- If a share started Hive and Android closes it in the background, opening Hive again shows the same photos once more: Android repeats the share, and it looks like a new one.
- Wallet still picks its pictures through Files.
