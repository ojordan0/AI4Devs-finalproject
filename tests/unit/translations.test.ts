import { readFileSync } from "node:fs";

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import en from "../../src/i18n/en.json";
import es from "../../src/i18n/es.json";

// Both languages need every message (FR-37; docs/07-SECURITY-AND-TESTING.md,
// section 2.2), with the same variables, and TypeScript checks each call's
// variables against the English file (design decision 3 of the T-37 change).

function keys(messages: object, prefix = ""): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === "object" && value !== null
      ? keys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

/** The message at a dotted key, such as `common.notifications`. */
function messageAt(messages: object, key: string): string {
  const value = key
    .split(".")
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown>)[part],
      messages,
    );
  if (typeof value !== "string") throw new Error(`No message at ${key}.`);
  return value;
}

/**
 * The names of an ICU message's arguments, including those inside `plural`
 * and `select` options: `{hasName, select, yes {Hi {name},} other {Hi,}}`
 * gives `hasName` and `name`. It reads the forms the message files use, which
 * have no quoting and no tags.
 */
function argumentNames(message: string): string[] {
  const names = new Set<string>();
  let at = 0;

  function read(pattern: RegExp): string {
    const match = pattern.exec(message.slice(at));
    if (!match) throw new Error(`Can't read "${message}" at ${at}.`);
    at += match[0].length;
    return match[1] ?? match[0];
  }

  /** Reads text up to the `}` that closes it, or to the end. */
  function text() {
    while (at < message.length && message[at] !== "}") {
      if (message[at] === "{") {
        at++;
        argument();
      } else {
        at++;
      }
    }
  }

  /** Reads an argument after its `{`, up to and including its `}`. */
  function argument() {
    names.add(read(/^\s*(\w+)\s*/));
    if (read(/^[,}]/) === "}") return;
    const type = read(/^\s*(\w+)\s*/);
    if (["plural", "select", "selectordinal"].includes(type)) {
      read(/^,\s*(?:offset:\d+\s*)?/);
      while (read(/^\s*([^\s{}]+\s*\{|\})/) !== "}") {
        text();
        read(/^\}/);
      }
    } else {
      // A formatted argument, such as `{count, number}`: its style has no braces.
      read(/^[^}]*\}/);
    }
  }

  text();
  return [...names].sort();
}

describe("translation files", () => {
  it("the Spanish and English files have the same keys", () => {
    expect(keys(es).sort()).toEqual(keys(en).sort());
  });

  it("no message is empty", () => {
    for (const messages of [en, es]) {
      const values = JSON.stringify(messages);
      expect(values).not.toMatch(/:\s*""/);
    }
  });

  it("T-37 a text formatted without its variables fails a test", () => {
    const errors: string[] = [];
    const t = createTranslator({
      locale: "en",
      messages: en,
      onError: (error) => errors.push(error.code),
    });

    // The type check fails on this call; if it ever stops failing, this
    // directive is unused and fails the type check itself.
    // @ts-expect-error `common.notifications` needs `hotkey`.
    const text = t("common.notifications");

    expect(errors).toEqual(["FORMATTING_ERROR"]);
    expect(text).toBe("common.notifications");
  });

  it("T-37 the message declaration matches the English file", () => {
    // Written by next-intl's plugin on `next dev` and `next build`; the type
    // check reads it in place of en.json.
    const declaration = readFileSync(
      new URL("../../src/i18n/en.d.json.ts", import.meta.url),
      "utf8",
    );
    const match =
      /declare const messages: ([\s\S]*);\s*export default messages;/.exec(
        declaration,
      );

    expect(match, "en.d.json.ts declares the messages").not.toBeNull();
    expect(JSON.parse(match![1]!)).toEqual(en);
  });

  it("T-37 each Spanish message uses the same variables as its English one", () => {
    const differences = keys(en).flatMap((key) => {
      const english = argumentNames(messageAt(en, key));
      const spanish = argumentNames(messageAt(es, key));
      return english.join() === spanish.join()
        ? []
        : [{ key, english, spanish }];
    });

    expect(differences).toEqual([]);
  });

  it("T-37 the variable reader finds arguments inside plural and select", () => {
    expect(argumentNames("Hello")).toEqual([]);
    expect(argumentNames("Added: {name}")).toEqual(["name"]);
    expect(
      argumentNames(
        "{count, plural, =0 {Today} one {In 1 day} other {In # days}}",
      ),
    ).toEqual(["count"]);
    expect(
      argumentNames(
        "{hasName, select, yes {Hi {name},} other {Hi,}} {inviter} invited you",
      ),
    ).toEqual(["hasName", "inviter", "name"]);
    expect(argumentNames("{count, number} of {max}")).toEqual(["count", "max"]);
  });
});
