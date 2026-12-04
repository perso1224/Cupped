This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Platforms (product owner decision)

- Every new feature and change is built for **both iOS and Android** by default.
- Only make a change iOS-only or Android-only when the owner explicitly says so.
- Where platforms differ (pickers, keyboard, shadows, back button), keep both working, with platform checks in code. Note in the reply what is untested on which device.

## Replies to the owner (owner preference)

- After finishing work, keep the summary very short (a few lines: what changed, what to test on which phone).
- Do not write long, detailed summaries of what was done; focus the reply on the suggested next step.

## Token budget (owner decision)

The owner's usage limit is shared by every session and subagent. Keep productivity, spend less:

- **Start sessions from `.claude/session-handoff.md`** (short). Read `docs/OTURUM_GECMISI.md` only with grep for a specific question. Keep the handoff short; append one line per finished task, rewrite instead of growing it.
- **Read narrowly**: `grep -n` / `sed -n` ranges instead of whole files; never re-read a file you just edited.
- **Screenshots are expensive**: one montage image per check, at deviceScaleFactor 1, only for visual changes. Skip renders for logic/text-only changes.
- **Subagents only when the owner asks**, at most 2 at a time, with a tool/screenshot budget in the prompt. Prefer `model: "sonnet"` for audits and searches.
- **Builds**: batch native changes into one build; don't start overlapping builds. **Never start a build on your own** (owner decision): collect native changes, list them under "Derleme bekleyenler" in the handoff, and start one build only when the owner says to send it. Poll build status with one scheduled check near the expected end time, not repeatedly.
- **Long sessions**: when the conversation gets long (or after a big task finishes), update the handoff and suggest the owner start a new session (`/clear`).
