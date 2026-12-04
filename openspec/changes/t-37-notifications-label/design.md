## Context

`ToastProvider` (`src/components/ui/toast.tsx`) passes `t("notifications")` to the `label` of Radix's `Toast.Provider`. Radix uses two labels:

- **`Toast.Provider` `label`** (default "Notification") is read before each toast. Radix renders it, followed by the toast's text, in a short-lived visually hidden status element.
- **`Toast.Viewport` `label`** (default "Notifications ({hotkey})") is the region's `aria-label`. Radix replaces `{hotkey}` in it with the viewport's `hotkey` (default `["F8"]`).

Today the message meant for the viewport goes to the provider, without its variable, and the viewport keeps Radix's English default.

The translation types (`src/i18n/types.d.ts`) give next-intl `typeof en`, where `en` is imported from `en.json`. TypeScript types JSON strings as plain `string`, so it checks keys but not a message's variables. next-intl's Next.js plugin can write a declaration of the English file with each message's exact text (`experimental.createMessagesDeclaration`). With `allowArbitraryExtensions` on, TypeScript reads `en.d.json.ts` in place of `en.json`, and `t()` then requires each message's variables with the right types. The plugin writes the file on `next dev`, `next build`, and `next typegen`, not on `tsc`. CI runs `npx tsc --noEmit` right after `npm ci`, without a build.

The browser tests run against a production build. next-intl's default error handler logs each formatting error to the console with its code, `FORMATTING_ERROR`, in production too.

## Goals / Non-Goals

**Goals:**

- Both Radix labels come from the translation files, fully formatted.
- Formatting any message without its variables, or with the wrong kind of value, fails the type check in client and server code alike.
- The Spanish file can't need a variable that the English file, and so the type check, doesn't know about.
- A browser test catches a formatting error on any screen, in either language.

**Non-Goals:**

- Changing next-intl's error handling at runtime, for example throwing on a formatting error. A missed variable should still show a readable page in production; the checks stop it before the merge.
- Checking server logs in the browser tests (see proposal.md, Non-goals).

## Decisions

### 1. Two messages, one per Radix label

`common.notification` ("Notificación", "Notification") becomes the provider's `label`. `common.notifications` keeps its `{hotkey}` variable and becomes the viewport's `label`, formatted by next-intl with the shortcut text built from the same constant that is passed as the viewport's `hotkey`. Radix then finds no `{hotkey}` left to replace.

- *Alternative: pass Radix the raw "Notificaciones ({hotkey})" so Radix fills it in.* next-intl would need `{hotkey}` escaped as literal text in both files, and the message would no longer be a normal message with a variable, which is what the type check is meant to see.
- *Alternative: drop the shortcut from the text.* The region would no longer tell keyboard users how to reach it, which is the reason Radix puts it there.

### 2. Strict message variables through next-intl's message declaration

The plugin in `next.config.ts` is given `experimental: { createMessagesDeclaration: "./src/i18n/en.json" }`, `tsconfig.json` gets `allowArbitraryExtensions: true`, and the generated `src/i18n/en.d.json.ts` is committed so `tsc` in CI sees it without a build. ESLint and Prettier skip it as a generated file. English is the reference language, as in `types.d.ts` today.

17 messages have variables today. Any existing call to one of them that the check flags, for missing values or values of the wrong type, is fixed in this change.

- *Alternative: a unit test that scans the source for `t("…")` calls.* It would have to follow namespaces, aliases, and `t.rich`, and would miss server code that formats through `getTranslations`. The type check covers every call the compiler sees.
- *Alternative: an `onError` that throws outside production.* The browser tests run a production build, so it wouldn't fail them. It also needs a client wrapper around `NextIntlClientProvider`, because functions can't be passed from the server layout.
- *Alternative: write the declaration with a project script instead of the plugin.* That duplicates what the plugin does on every build, and the two could disagree.

### 3. Unit tests guard the declaration, the Spanish file, and the check itself

`tests/unit/translations.test.ts` gains three tests:

- **T-37 a text formatted without its variables fails a test.** It builds a translator with next-intl's `createTranslator`, the English messages, and an `onError` that collects errors. It calls `t("common.notifications")` without values under `// @ts-expect-error`, and expects one `FORMATTING_ERROR`. If the type check stopped requiring the variable, the unused `@ts-expect-error` would fail `tsc`. The runtime assertion shows what users would get.
- **The committed declaration matches the English file.** The test compares the JSON in `en.d.json.ts` with `en.json`. A message edited without a `next dev` or `next build` afterwards then fails the tests instead of type-checking against old text.
- **Each Spanish message uses the same variables as its English one.** A small extractor in the test reads the argument names from each ICU message. It handles plain arguments, and `plural` and `select` with their sub-messages, which is all the files use. The test compares the two sets per key, so a Spanish-only variable can't slip past the English-based type check.

### 4. One helper collects console errors by pattern

`collectHydrationErrors` in `tests/e2e/support.ts` becomes a thin wrapper over a shared `collectPageErrors(page, pattern)`. A second wrapper, `collectFormattingErrors`, matches `FORMATTING_ERROR`. The new browser test in `app-shell.spec.ts` goes through each screen in Spanish and English and expects no collected errors:

- **New user, before onboarding:** Welcome and One last step.
- **Invitation link:** Invitation.
- **Seed member:** Lists, the item form, an item page, People, Group, and Profile.
- **Seed buyer:** To buy and My purchases.

It waits for each screen's heading so client components have rendered. The test is run first against the current toast to see it fail.

- *Alternative: fail on every console error.* Other screens may log unrelated errors, such as failed resource loads in tests, which are outside this ticket.

### 5. Group's tests check both labels exactly

The `toasts` locator in `group.spec.ts` uses the translated, formatted region name for the test's language instead of accepting either word. A new test opens Group in Spanish and English and checks the region's name. It cancels a pending invitation and checks that the status element Radix renders reads the translated word followed by the toast's message.

## Risks / Trade-offs

- [`createMessagesDeclaration` is marked experimental in next-intl] → It only writes a type declaration; the runtime is unchanged. If a future next-intl removes it, the check is lost but the app still works. The T-37 unit test then fails `tsc` through its unused `@ts-expect-error`, so the loss doesn't go unnoticed.
- [The committed declaration can go stale when someone edits `en.json` without running the app] → The declaration-match unit test fails in CI, and `next dev` or `next build` regenerates it.
- [Strict types may flag existing calls whose values have the wrong type, for example a string where a plural needs a number] → Each one is a real formatting risk and is fixed here. The ticket is size S; if fixes reach beyond the toast and a handful of call sites, the change is updated before continuing.
- [Radix's announcement element exists only briefly] → The Group test reads it right after the cancellation, using Playwright's retrying assertions, as the existing T-08 toast test does for the live region.
