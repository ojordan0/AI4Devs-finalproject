# Tasks

T-37 has no acceptance criterion IDs. Its scenarios are named after the ticket, as [Security and testing §2.6](../../../docs/07-SECURITY-AND-TESTING.md#26-coverage-targets) describes: "T-37 no screen logs a formatting error in Spanish or English" (task 1.2), "T-37 a text formatted without its variables fails a test" (task 3.3), "T-37 the notifications region is named in the page's language" (task 1.3), and "T-37 a toast is announced after the translated word for a notification" (task 1.4). The ticket's "Done when" conditions map to them as follows:

- **No screen logs a formatting error in Spanish or English:** tasks 1.2 and 2.3. The type check in group 3 covers server code.
- **The notifications region's accessible name is the translated text:** tasks 1.3 and 2.3.
- **A test fails if a string is formatted without its variables:** tasks 3.3 to 3.5 and the type check in CI.
- **All tests pass:** group 5.

Of the definition of done, items 3, 4, and 5 apply. Item 3 is group 5; no endpoint changes, so the OpenAPI document is unchanged. Item 4 is task 2.1, and item 5 is group 4.

## 1. Browser tests first

- [ ] 1.1 In `tests/e2e/support.ts`, add `collectPageErrors(page, pattern)`, which collects the page's `pageerror` and console error messages that match a pattern. Turn `collectHydrationErrors` into a wrapper over it, and add `collectFormattingErrors`, matching `FORMATTING_ERROR` (design decision 4). Verify with `npx tsc --noEmit` and `npm run test:e2e -- --grep T-36`, which must still pass.
- [ ] 1.2 In `tests/e2e/app-shell.spec.ts`, add "T-37 no screen logs a formatting error in Spanish or English". For Spanish and then English, it opens each screen and waits for its heading, then expects no collected formatting errors:
  - **New user:** Welcome and One last step.
  - **Invitation link from `createInvitation`:** Invitation.
  - **Seed member (`ana`):** Lists, the item form, a seed item's page, People, Group, and Profile.
  - **Seed buyer:** To buy and My purchases.
- [ ] 1.3 In `tests/e2e/group.spec.ts`, change the `toasts` locator to the region name for the test's language, `common.notifications` with `{hotkey}` replaced by `F8`. Add "T-37 the notifications region is named in the page's language", which opens Group in Spanish and then English and checks the region's accessible name exactly.
- [ ] 1.4 In `tests/e2e/group.spec.ts`, add "T-37 a toast is announced after the translated word for a notification". For Spanish and then English, a member cancels a pending invitation, and the test checks that Radix's status element reads the language's `common.notification` text followed by the cancellation message, and never `common.`.
- [ ] 1.5 Run `npm run test:e2e -- --grep T-37` in Chromium and WebKit against the current `ToastProvider`. Confirm the tests in 1.2 to 1.4 fail on the formatting error, the English region name in Spanish, and the message key, and record the failing output for the pull request.

## 2. Toast labels

- [ ] 2.1 Add `common.notification` to `src/i18n/es.json` ("Notificación") and `src/i18n/en.json` ("Notification"), and keep `common.notifications` with its `{hotkey}` variable. Verify with `npm run test:unit -- translations`.
- [ ] 2.2 In `ToastProvider` (`src/components/ui/toast.tsx`), pass `t("notification")` as the `Toast.Provider` `label`. Add a hotkey constant (`["F8"]`), pass it as the `Toast.Viewport` `hotkey`, and pass `t("notifications", { hotkey })` as the viewport's `label`, with the shortcut text built from that constant (design decision 1). Update the component's comment to say which label is which. Verify with `npx tsc --noEmit`.
- [ ] 2.3 Run `npm run test:e2e -- --grep "T-37|T-08"` in Chromium and WebKit, and confirm the T-37 tests and the existing Group toast tests pass.

## 3. Type check of message variables

- [ ] 3.1 In `next.config.ts`, pass `experimental: { createMessagesDeclaration: "./src/i18n/en.json" }` to `createNextIntlPlugin`. In `tsconfig.json`, set `allowArbitraryExtensions: true`. Run `npx next typegen`, or `npm run build` if typegen doesn't run the plugin, to generate `src/i18n/en.d.json.ts`, and commit it. Add it to `.prettierignore` and to the ESLint ignores as a generated file. Update the comment in `src/i18n/types.d.ts` to say that message variables are checked too (design decision 2). Verify the file exists and `npm run lint` passes.
- [ ] 3.2 Run `npx tsc --noEmit` and fix every call it flags for a message's variables, in client and server code. List each fix for the pull request. If the fixes go well beyond the toast and a few call sites, stop and update the change first (design, Risks). Verify `npx tsc --noEmit` passes.
- [ ] 3.3 In `tests/unit/translations.test.ts`, add "T-37 a text formatted without its variables fails a test". It builds a translator with `createTranslator` from `next-intl`, the English messages, and an `onError` that collects errors, and calls `t("common.notifications")` without values under `// @ts-expect-error`. It expects one error with the code `FORMATTING_ERROR` (design decision 3). Confirm that removing the `@ts-expect-error` line makes `npx tsc --noEmit` fail, then restore it. Verify with `npm run test:unit -- translations`.
- [ ] 3.4 In `tests/unit/translations.test.ts`, add "T-37 the message declaration matches the English file". It reads `src/i18n/en.d.json.ts`, takes the JSON after `declare const messages:`, and expects it to equal `en.json`. Confirm that it fails when `en.json` gains a message the declaration lacks, then restore the file. Verify with `npm run test:unit -- translations`.
- [ ] 3.5 In `tests/unit/translations.test.ts`, add "T-37 each Spanish message uses the same variables as its English one", with a small extractor that reads argument names from plain arguments and from `plural` and `select` sub-messages. Confirm it fails when a Spanish message gains a variable, then restore the file. Verify with `npm run test:unit -- translations`.

## 4. Documents

- [ ] 4.1 In [UX §2.10](../../../docs/02-UX-DESIGN.md#210-spanish-interface-strings), add the rows "Notification | Notificación" and "Notifications (F8) | Notificaciones (F8)". Bump the document's version and date in its header.
- [ ] 4.2 In the Translations row of [Security and testing §2.2](../../../docs/07-SECURITY-AND-TESTING.md#22-what-each-component-is-tested-with), add the type check of message variables against the English file, the unit tests that the declaration matches it and that both files use the same variables, and the browser test that no screen logs a formatting error. Bump the document's version and date in its header.
- [ ] 4.3 Run `npm run check:links` and confirm every link and anchor resolves.

## 5. Checks

- [ ] 5.1 Run the whole browser suite (`npm run test:e2e`) in Chromium and WebKit and confirm it passes.
- [ ] 5.2 Run `npm run lint`, `npx tsc --noEmit`, and `npm test`, and confirm they pass.
