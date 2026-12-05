// What the shipped pages claim about what this site keeps in a visitor's browser.
//
// Until Annexure shipped, `privacy/index.html` could truthfully say of the whole site: "Apart from the Threadprint
// unlocks described in its section above, it stores nothing in your browser." Annexure writes `aetrix.unlocks.v1` and
// `aetrix.unlockRequest.v1` to this same origin, so that sentence became false the moment the second product arrived —
// on a privacy policy, with a green test suite, because until this file existed nothing in `tests/` read a legal page.
//
// This is a test of an ABSENCE, and absence tests rot: a list of three banned phrases passes the day someone writes a
// fourth way of saying it. So this does not ban phrases. It enumerates the shipped pages by looking at the directory,
// reads what a reader actually reads (visible text, plus the attributes a search result or a screen reader shows), and
// looks for the SHAPE of the claim: a universal negation ("nothing", "no data", "nowhere") next to a verb for keeping,
// or a keeping verb negated over an object that scopes nothing ("does not store anything"). A claim that names what it
// is about — "the chat is never stored", "we keep no copy of them" — stays true and passes.
//
// Ported from the Annexure repository's tests/guide.test.ts, where the same detector guards that product's own pages.
// Carried across deliberately: the TRUE-control set (a detector with no control set drifts into flagging everything),
// and the fix for a bug that version had — an earlier shape wrote `\b(?:never|not|n't|…)`, and `\b` before `n't`
// matches nothing inside "doesn't", so every contraction slipped through. Contractions are in the FALSE set below.
//
// ---- THE BLIND SPOT, which matters more than anything this file catches -------------------------------------------
//
// This detector assumes that a claim which NAMES ITS OBJECT is true. That assumption is what makes it usable — without
// it, every honest sentence on these pages gets flagged — and it is also a hole you could drive a lorry through.
// Every FALSE claim about the thing that actually IS stored passes here by design:
//
//     "Annexure never stores your unlock in this browser."     (names its object; false)
//     "The fingerprints are never kept in this browser."       (names its object; false)
//     "The only thing it writes to your browser is an unlock."  (positive voice; false — see below)
//
// That third one is not hypothetical. The first fix to the sentence this file was written for replaced a false
// universal negation with a false POSITIVE list: it said the site writes only a Threadprint or Annexure unlock, when it
// also writes `aetrix.unlockRequest.v1` — written when a customer clicks "I have a key", bought or not — and caches
// Annexure's whole bundle in Cache Storage behind a service worker. A green run here said nothing about it, because a
// positive scoped claim is not a shape this file hunts. It was caught by a person reading the page.
//
// So: a green suite here means no page makes a sweeping claim that nothing is kept. It does NOT mean the pages describe
// storage correctly. Only reading them against the code does that.
//
// Three claim families have gone false on these pages, and this file now guards all three — what is STORED in a
// visitor's browser (here), what is SENT to the payment provider (below), and WHEN AN UNLOCK CODE CAN BE SEEN (its own
// describe, further down). It also resolves every internal link against the tree, which is not a claim about the
// products but is the same failure: prose this repository publishes, asserting something that is not so.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { describe, expect, it, test } from 'vitest';
import { MIN_SKETCH } from '../unlock-src/sketch';
import { REQUEST_KEY, UNLOCKS_KEY } from '../unlock-src/unlocks';

/** Every .html file this repository serves, found by looking rather than by being told, so a page added later is covered. */
const htmlUnder = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => {
      if (e.isDirectory()) return e.name.startsWith('.') || e.name === 'node_modules' || e.name.startsWith('dist') ? [] : htmlUnder(join(dir, e.name));
      return e.name.endsWith('.html') ? [join(dir, e.name)] : [];
    })
    .sort();

/** The text a reader gets from a page: block boundaries kept as line breaks, comments and scripts dropped, attributes that are read aloud or shown in results added. */
function visibleText(source: string): string {
  const entities: Record<string, string> = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"',
    mdash: '-', ndash: '-', hellip: '...',
  };
  const attrs = [...source.matchAll(/\b(?:content|alt|title|aria-label)=("([^"]*)"|'([^']*)')/g)].map((m) => m[2] ?? m[3] ?? '');
  return (
    source
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
      // Source line breaks are not sentence breaks: only a block-level tag (below) is allowed to end a line.
      .replace(/\s+/g, ' ')
      .replace(/<\/?(?:a|b|i|u|em|strong|span|code|kbd|abbr|small|mark|sub|sup|output)\b[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, '\n')
      .concat('\n', attrs.join('\n'))
      .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
        if (e[0] === '#') return String.fromCodePoint(e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
        return entities[e.toLowerCase()] ?? all;
      })
      // Typographic quotes and dashes, so a pattern is written once.
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—]/g, '-')
      .replace(/[ \t]+/g, ' ')
  );
}

/** Sentences, and the loose lines (headings, card titles) that carry no full stop and would otherwise fuse with what follows. */
const sentencesOf = (text: string) =>
  text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

const KEEP_VERB =
  String.raw`(?:stor(?:e|es|ed|ing|age)|sav(?:e|es|ed|ing)|kept|keep(?:s|ing)?|writ(?:e|es|ten|ing)|wrote|cach(?:e|es|ed|ing)|persist\w*|remember\w*|retain\w*|recorded|recording|logged|held|plac(?:e|es|ed|ing)|put(?:s|ting)?|commit(?:s|ted|ting)?|preserv\w*|stash\w*)`;
/** The same verbs in the forms a negator takes: "does not store", "isn't storing", "won't keep". */
const KEEP_VERB_AFTER_NOT =
  String.raw`(?:stor(?:e|es|ing)|sav(?:e|es|ing)|keep(?:s|ing)?|writ(?:e|es|ing)|cach(?:e|es|ing)|remember(?:s|ing)?|retain(?:s|ing)?|record(?:s|ing)?|log(?:s|ging)?|persist(?:s|ing)?|plac(?:e|es|ing)|put(?:s|ting)?|commit(?:s|ting)?|preserv(?:e|es|ing))`;
/** And as participles, for "is never kept", "not one byte is written". */
const KEPT =
  String.raw`(?:stored|saved|kept|written|cached|remembered|retained|recorded|logged|persisted|placed|put|committed|preserved)`;
/** Every negator, contractions included. There is no word boundary inside "doesn't", so "n't" stands on its own. */
const NOT = String.raw`(?:\b(?:never|not|no longer|will not|neither)|n't)`;
// Not here: "records" and "holds", which are as often about a page or a document ("nothing that records where it came
// from", "the page that holds your conversation"). "holds nothing" is caught by its own shape below.
// "no cookie" and "nothing is uploaded" are deliberately NOT here: the first is still true, and neither is a claim about keeping.
//
// A claim that names what it is about is a true claim, and these pages are full of them: "we keep no copy of them",
// "no copy of the chat is cached". So a copy, a record or a history only counts when it is scoped to nothing named.
const THING = String.raw`(?:chats?|exports?|imports?|messages?|conversations?|photographs?|downloads?|pdfs?|files?|documents?)`;
// Deliberately NO pronouns here. "we keep no record of them" scopes nothing by itself — see `onlyPronounScoped` below,
// which is how the one real sentence that needs them ("your download, your conversations or your PDFs … no copy of
// them") passes without "of them" becoming a blanket exemption.
const SCOPED = String.raw`of\s+(?:the|your|this|that|any|our)\s+${THING}`;
const NOTHING = String.raw`(?:nothing|none|nowhere|no data|no information|no trace|no state|no storage|no local storage|no browser storage|no (?:copy|copies|records?|history)(?!\s+${SCOPED}))`;
// The objects that leave a keeping claim universal. A named object ("your full payment card details", "the export")
// scopes the claim and is left alone; none of these scope anything.
const ANY_OBJECT = String.raw`(?:anything|any\b|a thing|a trace|anywhere|(?:your |the |all )?(?:data|information|state)\b)`;
// The article is optional, so "writes to local storage" and "written to disk" are seen; the possessive form too.
const WHERE = String.raw`(?:to|in|into|on)\s+(?:(?:your|the)\s+)?(?:browser(?:'s)?\s+storage|browser|local\s?storage|session\s?storage|device|computer|machine|disk|hard drive)`;
/**
 * `NOTHING` standing as the subject of some verb other than a keeping one, which makes it a claim about that verb and
 * not about storage: "our apps keep your data on your own device, none of them contain analytics or tracking". Without
 * this, any sentence pairing a "keep" with an unrelated "none" is flagged.
 */
const AS_SUBJECT = String.raw`(?:\s+of\s+(?:them|it|us|these|those|(?:our|the)\s+\w+))?\s+(?:contains?|includes?|runs?|uses?|needs?|sends?|has|have|had|does|do|requires?|carr(?:y|ies)|shows?|sets?|asks?|reads?|touches?)\b`;
/** "nothing to sign up for" is about effort, not storage. Only these verbs make it that idiom. */
const AS_EFFORT = String.raw`\s+to\s+(?:sign|set|install|configure|download|pay|do|learn|read|choose)\b`;
const SHAPES: RegExp[] = [
  // "Nothing is kept", "nothing about it is stored", "stored nowhere", "no state is kept".
  new RegExp(String.raw`\b${NOTHING}(?!${AS_EFFORT})\b[^.!?\n]{0,80}\b${KEEP_VERB}\b`, 'i'),
  // "keeps nothing between visits", "stores, apart from a few preferences, nothing at all", "keeps in your browser no
  // record of what you unlocked". The gap stays wide: the sentence this file exists to repair put its qualifier before
  // the verb, and the same sentence with the qualifier moved inside the clause is the same claim.
  new RegExp(String.raw`\b${KEEP_VERB}\b[^.!?\n]{0,40}\b${NOTHING}\b(?!${AS_SUBJECT})`, 'i'),
  // "does not store anything", "never saves any data", "isn't storing anything", "does not write to your browser",
  // "neither product stores anything". A negated keep verb over an object that scopes nothing.
  new RegExp(String.raw`${NOT}\s+(?:\w+\s+){0,2}?${KEEP_VERB_AFTER_NOT}\s+(?:${ANY_OBJECT}|${WHERE})`, 'i'),
  // The same with a participle and a universal object ("is never kept anywhere", "not stored any data").
  new RegExp(String.raw`${NOT}\s+(?:\w+\s+){0,2}?${KEPT}\s+(?:anything|any\b|a thing|your data|your information|data\b|information\b|a trace|anywhere|${WHERE})`, 'i'),
  // "Not one byte is written to your browser", "no single record is kept".
  new RegExp(String.raw`\b(?:not|no)\s+(?:one|a single)\s+\w+\s+(?:is|are|was|were|gets?)\s+(?:ever\s+)?${KEEP_VERB}\b`, 'i'),
  // "keeps no files", "stores no personal data": a keep verb straight onto "no", unless the "no" is scoped.
  new RegExp(String.raw`\b(?:stores?|keeps?|saves?|retains?|caches?|writes?|places?|puts?)\s+(?:absolutely\s+)?no\b(?![^.!?]{0,25}\b${SCOPED})`, 'i'),
  /\bzero\s+(?:data|storage|retention|persistence|logs?|cookies?)\b/i,
  // "your data is not stored", "everything is never saved": a universal subject, where "the chat is never stored" names one
  new RegExp(String.raw`\b(?:anything|everything|any data|your data|all data|your information|all information)\b[^.!?\n]{0,40}\b(?:is|are|gets?|stays?)\s+(?:never|not)\s+${KEEP_VERB}\b`, 'i'),
  // The idioms for the same claim. "leaves no trace" is about the browser here; WhatsApp's view-once media leaves no trace in an export, and that is true.
  /\bleaves? no trace\b[^.!?\n]{0,30}\b(?:browser|device|computer|machine|tab)\b|\b(?:holds?|retains?|keeps?)\s+(?:absolutely\s+)?nothing\b|\b(?:leaves?|left)\s+nothing\b|\bnothing\s+(?:is\s+)?(?:left\s+)?(?:behind|remains?)\b|\bnothing\s+surviv\w+|\bstateless\b|\bephemeral\b|\bforgets? everything\b|\bnowhere for\b/i,
  /\b(?:does not|doesn't|do not|don't|never|will not|won't)\s+use\s+(?:(?:your|the)\s+)?(?:browser(?:'s)?|local|session)\s+storage\b/i,
  /\bwithout\s+(?:storing|saving|keeping|writing|caching|placing|committing)\b/i,
  /\b(?:stays?|lives?|exists?)\s+(?:only\s+)?(?:entirely\s+)?in\s+(?:the|your)\s+(?:browser\s+)?(?:tab|memory)\b/i,
];

/**
 * Whether a flagged sentence was flagged only because a pronoun scoped its claim, with the antecedent right there in
 * the same sentence. The live terms pages depend on this: "We never receive your download, your conversations or your
 * PDFs, and keep no copy of them, so we cannot produce them to anyone" is true, and "this browser keeps no copy of
 * them", with nothing named before it, is not.
 *
 * Tested by substitution rather than by exemption: the pronoun is replaced with a named object, and the sentence is run
 * again. If it comes back clean the pronoun was the only reason it matched; if something else in it is still a claim,
 * the sentence stays flagged. So "of them" can never excuse a second claim riding along in the same sentence.
 */
const NAMED_THING = new RegExp(String.raw`\b${THING}\b`, 'i');
function onlyPronounScoped(sentence: string): boolean {
  const m = /\bof\s+(?:them|it|those|these)\b/i.exec(sentence);
  if (!m || !NAMED_THING.test(sentence.slice(0, m.index))) return false;
  const named = `${sentence.slice(0, m.index)}of the chat${sentence.slice(m.index + m[0].length)}`;
  return !SHAPES.some((re) => re.test(named));
}

const falseStorageClaims = (text: string) =>
  sentencesOf(text).filter((s) => SHAPES.some((re) => re.test(s)) && !onlyPronounScoped(s));

/**
 * The copy in a TypeScript page: string and template literals, long enough to be a sentence rather than a key.
 *
 * Typographic quotes and dashes are folded the way `visibleText` folds them, so a pattern is still written once. That
 * is not cosmetic here: the unlock page's own copy is authored with a real apostrophe ("won’t let us remember"), and
 * the `n't` negator these detectors rely on is written with a straight one. Without this, every contraction in a
 * TypeScript page slipped past — the same bug the storage detector was ported with a fix for, in the one scan that
 * reads code instead of HTML.
 */
const copyOf = (code: string) => {
  const stripped = code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:"'`\\])\/\/.*$/gm, '$1');
  return [...stripped.matchAll(/"([^"\n]{12,})"|'([^'\n]{12,})'|`([^`]{12,})`/g)]
    .map((m) => (m[1] ?? m[2] ?? m[3] ?? '').replace(/\$\{[^}]*\}/g, ' ').replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-');
};

/** Every page the site serves, plus the source of the one page that is built. */
const shipped = htmlUnder('.');
const textOfPage = (f: string) => visibleText(readFileSync(f, 'utf8'));
/** What a reader meets on a page, whether its copy is in HTML or in the TypeScript that renders it. */
const readableText = (f: string) => (f.endsWith('.ts') ? copyOf(readFileSync(f, 'utf8')) : textOfPage(f));
/**
 * Everything a reader can read, which is not the same list as the pages. `unlock-src/page.ts` holds the unlock page's
 * own copy — "This is your unlock code…", "This browser won't let us remember the unlock…" — and that copy ships. The
 * send scan has always read it, with the reason "that is where the claim shipped"; the storage scan read only `.html`
 * until 2026-12-05, so a universal "nothing is stored" sentence written into `page.ts` would have shipped unflagged.
 * The two scans now read the same list, because a claim does not become safe by being written in TypeScript.
 */
const READABLE = [...shipped, 'unlock-src/page.ts'];

describe('what the shipped pages say about storage', () => {
  it('enumerates the pages by looking, and finds the legal pages, the home page, every product page and the unlock page', () => {
    expect(shipped).toEqual(expect.arrayContaining([
      'index.html', 'privacy/index.html', 'terms/index.html',
      'threadprint/index.html', 'duplex/index.html',
      'unlock-src/index.html', 'unlock/index.html',
    ]));
    // The unlock page's copy is in TypeScript, and both scans read it: the send scan always has, the storage scan
    // since 2026-12-05. Asserted rather than assumed, so dropping it from the list is a failure and not a quiet gap.
    expect(READABLE).toContain('unlock-src/page.ts');
    // A scan of nothing proves nothing.
    for (const f of READABLE) expect(readableText(f).trim().length, f).toBeGreaterThan(40);
  });

  /**
   * The TypeScript path, end to end, on a synthetic source rather than on the real `page.ts` — so this proves the
   * reader works without depending on a sentence being wrong in a file that must not be edited (any change to
   * `unlock-src/` makes the committed `unlock/` stale and turns `tests/checkLive.test.ts` red).
   *
   * Three things at once: copy is lifted out of the literals, a real apostrophe is folded to a straight one so the
   * `n't` negator sees it, and a comment is not copy — a developer's note that nothing is stored is not a claim to a
   * reader, and flagging it would train people to word their comments around the detector.
   */
  it('reads a claim written into a TypeScript page, apostrophe and all, and ignores the comments', () => {
    const code = ["const warn = () => h('p', {}, 'This browser won’t store anything about your chat.');", '// Nothing is stored anywhere.'].join('\n');
    expect(copyOf(code)).toBe("This browser won't store anything about your chat.");
    expect(falseStorageClaims(copyOf(code))).toEqual(["This browser won't store anything about your chat."]);
    expect(copyOf('// Nothing is stored anywhere.')).toBe('');
  });

  it('holds its premise: this origin really is written to, under both keys', () => {
    expect([UNLOCKS_KEY, REQUEST_KEY]).toEqual(['aetrix.unlocks.v1', 'aetrix.unlockRequest.v1']);
    const unlocks = readFileSync('unlock-src/unlocks.ts', 'utf8');
    expect(unlocks).toContain('storage.setItem(UNLOCKS_KEY');
    expect(unlocks).toContain('storage.setItem(REQUEST_KEY');
  });

  // The detector is tested before it is trusted: what it must catch, including phrasings no page has used yet, and what
  // it must leave alone, which is every true thing these pages already say.
  it('flags the claim in every shape it has been written in, and some it has not', () => {
    const FALSE = [
      // the sentence Annexure's arrival made false, as it was shipped
      'Apart from the Threadprint unlocks described in its section above, it stores nothing in your browser.',
      // as shipped on the other repository's pages
      "Nothing is written to the browser's storage - no history, no cache of the conversation, no cookie.",
      'The chat is never uploaded, and nothing about it is stored.',
      'Nothing is kept',
      'The tool keeps nothing between visits.',
      'Nothing is saved',
      // other ways of saying it
      'Annexure never stores any data.',
      'We do not save anything.',
      'No data is stored anywhere.',
      'Your messages leave no trace in the browser.',
      'Annexure leaves nothing behind in your browser once the tab is closed.',
      'Once the tab is closed there is nothing left behind.',
      'Everything stays in the tab.',
      'It works without storing anything.',
      'Annexure does not use local storage.',
      'No cookies, no local storage, nothing retained.',
      'Nothing persists after you close the tab.',
      'Your data is never kept.',
      'This site stores nothing in your browser.',
      // contractions, the shape the first version of this detector could not see at all
      "Annexure doesn't store anything.",
      "We don't keep any data.",
      "Annexure doesn't keep anything on your computer.",
      "Annexure doesn't remember anything about you.",
      'Annexure does not write to your browser.',
      "It won't save a thing.",
      'Annexure keeps no files.',
      'Zero data retention.',
      'Annexure stores no personal data.',
      'Stateless by design.',
      'Nothing at all is remembered between visits.',
      'The page holds nothing once you close it.',
      'No copy is kept.',
      'It keeps no record of what you do.',
      // The two clause guards above narrow the shapes, so the narrowed shapes are held to what they must still see.
      'It keeps nothing between visits.',
      'Your unlock is stored nowhere.',
      'Nothing about it is stored.',
      // The shipped-and-false sentence this file exists to repair, with its qualifier moved inside the clause. A gap
      // narrow enough to miss these would miss the whole family the task was about.
      'The site stores, apart from a few preferences, nothing at all.',
      'This site keeps in your browser no record of what you unlocked.',
      'It keeps, between visits, nothing at all.',
      'It stores only what you type and nothing else.',
      // "nothing to <do something>" is an idiom about effort, not storage, but only for those verbs.
      'There is no data to store in your browser.',
      'There is nothing to save on your computer.',
      // A pronoun scopes nothing on its own: these name no antecedent, so they are claims about everything.
      'We keep no record of them.',
      'This browser keeps no copy of them.',
      // Progressive, which the contraction shape could not see
      "Annexure isn't storing anything.",
      "We aren't keeping any data.",
      // Verbs for keeping that were missing
      'Nothing is placed in your browser.',
      'Nothing is put on your computer.',
      'Nothing is committed to your browser.',
      'No state is kept.',
      'Nothing survives a reload.',
      'Not one byte is written to your browser.',
      // A negator that was missing
      'Neither product stores anything in your browser.',
      // A place named without an article, and the possessive
      'Annexure never writes to local storage.',
      'Nothing is written to disk.',
      "Annexure does not use your browser's storage.",
      // A negated participle over a universal object. This shape shipped with no control at all: it matched none of
      // the 34 above, so deleting it left the suite green and nothing said whether it worked. These three are its own —
      // "kept" and "written" are participles, which the negated-verb shape above does not carry, and "anywhere" and
      // "to your browser" are not objects the universal-negation shapes see.
      'The unlock is never kept anywhere.',
      'The record is not saved anywhere.',
      'The sketch is never written to your browser.',
    ];
    // Collected rather than asserted one by one, so a run reports every gap at once instead of only the first.
    expect(FALSE.filter((s) => falseStorageClaims(s).length === 0), 'these claims slipped past the detector').toEqual([]);

    /**
     * Every shape earns its place. One of them shipped matching none of these controls: deleting it left the suite
     * green, so nothing said whether it worked, which is how a detector quietly becomes decoration. Each shape must
     * catch a control that no other shape catches — delete the shape and that control slips, loosen it and this fails.
     */
    const matchedBy = (s: string) => SHAPES.map((re, i) => (re.test(s) ? i : -1)).filter((i) => i >= 0);
    const orphans = SHAPES.map((_, i) => i).filter(
      (i) => !FALSE.some((s) => { const m = matchedBy(s); return m.length === 1 && m[0] === i; }),
    );
    expect(orphans, 'these shapes catch no control of their own, so nothing proves they work').toEqual([]);

    const TRUE = [
      'The chat itself is never stored.',
      'No copy of the chat is cached.',
      "Annexure doesn't store the chat.",
      'It does not keep the export.',
      'Annexure keeps no copy of the chat.',
      'The page that holds your conversation makes no network connections at all: as built, it cannot.',
      'No pagination, no way to cite a line, nothing that records where it came from.',
      'The page that holds your chat talks to nothing but this site.',
      'Reloading the tab loses the import, and the work starts again.',
      'No cookie is set.',
      "The page's security policy names no other host.",
      'It sends Dodo your licence key and a random label, and nothing about the chat.',
      'The export is read inside the browser tab and never leaves the machine.',
      'Nothing is uploaded.',
      'No analytics, no error reporting, no hosted fonts.',
      'The browser keeps a small record of the unlock.',
      "Clear this site's data in your browser to remove it.",
      // sentences these pages already carry, every one of them true
      'It sets no cookies and runs no analytics or tracking scripts.',
      'Nothing else is transmitted.',
      'Duplex does not read, collect, or transmit anything inside those instances.',
      'We do not receive or store your full payment card details.',
      'We never receive your download, your conversations or your PDFs, and keep no copy of them, so we cannot produce them to anyone.',
      'All of this stays in your browser and is never sent to us.',
      'Apart from the update check and the license handling above, Duplex makes no network requests.',
      'A saved PDF is an ordinary file and is not tamper-evident.',
      'Nothing about the conversation is ever sent.',
      'Nothing about your chats, the people in them, or your export is sent to us or to anyone else.',
      // Two clauses, neither of them the claim: the first is about accounts, the second names the conversation.
      'There is nothing to sign up for, and your conversation is never stored.',
      // "none" here is about analytics, a sentence away from a "keep" that is about the device.
      'The short version: our apps keep your data on your own device, none of them contain analytics or tracking, and we never receive a copy of what you work on.',
    ];
    expect(TRUE.filter((s) => falseStorageClaims(s).length > 0), 'these true sentences were flagged').toEqual([]);
  });

  /**
   * The terms name the shortest chat that can be unlocked, in words. A number written into prose drifts away from the
   * constant it describes, so this reads the constant and requires the page to agree with it.
   */
  it('states the shortest unlockable chat as the code defines it, not as a number someone typed', () => {
    const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
    expect(MIN_SKETCH).toBe(9);
    expect(textOfPage('terms/index.html')).toContain(`fewer than ${words[MIN_SKETCH]} messages`);
  });

  /**
   * What the pages claim the unlock page SENDS.
   *
   * `unlock-src/flow.ts` sends Dodo Payments three things: the licence key, a random label for the activation
   * (`<product>-<8 characters>`), and, when an unlock is moved, the earlier activation's id. Until 2026-12-05 the
   * unlock page's own fine print said it sends "only your licence key" — false, on the page where the claim is most
   * load-bearing, since it is read with a key in hand — and `threadprint/index.html` said the same, while
   * `privacy/index.html` had described the label correctly ever since Annexure shipped. One claim, three places:
   * fixing the instance in front of you is what leaves the others standing, which is the whole reason this exists.
   *
   * So this pins no wording. It holds the premise from the code, then looks for the SHAPE of the old claim anywhere a
   * reader can meet it: a restriction ("only", "nothing but", "just") between a verb for sending and the licence key.
   * The unlock page's own copy is in TypeScript, not in a .html file, so its literals are read as well — that is where
   * the claim shipped, and the page scan alone would have gone on missing it.
   *
   * `unlock/index.html`, the built page, is in the scan because `htmlUnder` finds it; its JavaScript bundle is not,
   * because `visibleText` drops `<script>`. The copy that ships in that bundle is read at its source instead, in
   * `unlock-src/page.ts` — which is the same text, as `tests/checkLive.test.ts` now requires the committed `unlock/`
   * to equal a fresh build of `unlock-src/`. (This comment used to say `unlock/` was left out because its bundle still
   * carried the old sentence until a rebuild. `865b624` did that rebuild, and the sentence is gone.)
   */
  describe('what the pages claim is sent to the payment provider', () => {
    const SEND = String.raw`(?:sends?|sending|sent|transmits?|transmitted|shares?|shared|passes|passed|gives?)`;
    const ONLY = String.raw`(?:only|nothing but|nothing else but|just|solely|no more than|and nothing else)`;
    const KEY = String.raw`licen[cs]e key`;
    const CLAIMS: RegExp[] = [
      // "sends Dodo Payments only your licence key", "passes just the licence key"
      new RegExp(String.raw`\b${SEND}\b[^.!?\n]{0,60}\b${ONLY}\b[^.!?\n]{0,40}${KEY}`, 'i'),
      // "only your licence key is sent", "the licence key and nothing else is sent"
      new RegExp(String.raw`\b${ONLY}\b[^.!?\n]{0,30}${KEY}\b[^.!?\n]{0,40}\b(?:is|are|gets?|was|were)\s+(?:ever\s+)?(?:${SEND})`, 'i'),
      // "sends your licence key and nothing else", and the same in the passive ("the key and nothing else is sent")
      new RegExp(String.raw`\b${SEND}\b[^.!?\n]{0,40}${KEY}\b[^.!?\n]{0,20}\band nothing else\b`, 'i'),
      new RegExp(String.raw`${KEY}\b[^.!?\n]{0,20}\band nothing else\b[^.!?\n]{0,20}\b(?:is|are|gets?|was|were)\s+(?:ever\s+)?(?:${SEND})`, 'i'),
    ];
    const overclaims = (text: string) => sentencesOf(text).filter((s) => CLAIMS.some((re) => re.test(s)));

    it('holds its premise: the page really sends a label and, on a move, the earlier activation', () => {
      const flow = readFileSync('unlock-src/flow.ts', 'utf8');
      expect(flow).toContain('license_key_instance_id: oldInstance');
      expect(flow).toMatch(/name: `\$\{req\.product\}-\$\{randomId\(8\)\}`/);
    });

    it('flags the claim in the shapes it was shipped in, and leaves the honest sentences alone', () => {
      const FALSE = [
        'This page sends Dodo Payments only your licence key.', // the unlock page, as shipped
        'Unlocking happens on a separate page that sends Dodo only your licence key.', // threadprint/index.html, as shipped
        'Only your license key is ever sent.',
        'It sends nothing but your licence key.',
        'The page transmits just your licence key.',
        'We send no more than your licence key to the provider.',
        'It sends your licence key and nothing else.',
        'The licence key and nothing else is transmitted.',
      ];
      expect(FALSE.filter((s) => overclaims(s).length === 0), 'these claims slipped past').toEqual([]);
      const TRUE = [
        'This page sends Dodo Payments your licence key and a random label for the activation.',
        'It sends Dodo your licence key and a random label for this browser, and nothing about the chat.',
        'When you move an unlock to another computer, it also sends the identifier of the earlier activation.',
        'Nothing about the conversation is ever sent.',
        'Your licence key arrives by email.',
        'The license key on its own does not move anything, it activates afresh.',
        'We hold only order and license records from Dodo Payments, such as your email address and your license key.',
        'That page sends the license provider (Dodo Payments) two things:',
        'Nothing else is transmitted.',
      ];
      expect(TRUE.filter((s) => overclaims(s).length > 0), 'these true sentences were flagged').toEqual([]);
    });

    test.each(READABLE)('%s does not say the unlock page sends only the licence key', (file) => {
      const text = readableText(file);
      expect(text.trim().length, file).toBeGreaterThan(40); // a scan of nothing proves nothing
      expect(overclaims(text), file).toEqual([]);
    });
  });

  /**
   * Only Duplex can deactivate a licence from inside the app: `Sources/Duplex/LicenseSheet.swift` has a "Deactivate
   * This Mac" button that calls the provider's deactivate endpoint. Annexure's application source contains the word
   * nowhere, and Threadprint's unlock is released by pasting an unlock code into the unlock page, not by a control of
   * its own. This page said "Deactivate a license from inside the app at any time" with no product named, directly
   * after a Duplex-only item, and two items below one that says only we can reset a spent single-chat key.
   *
   * So any sentence offering that control has to say whose it is. Checked by looking for the claim rather than by
   * pinning the sentence, and required to find at least one, so deleting the item does not quietly pass.
   */
  it('names the product whenever it offers to deactivate a licence from inside an app', () => {
    let found = 0;
    for (const file of shipped) {
      for (const s of sentencesOf(textOfPage(file))) {
        if (!/\bdeactivat\w*\b[^.!?\n]{0,60}\b(?:licen[cs]e|activation)\b|\bdeactivate\b[^.!?\n]{0,30}\b(?:your|this)\s+Mac\b/i.test(s)) continue;
        if (!/\bfrom inside\b|\bin the app\b|\bin-app\b|\bat any time\b/i.test(s)) continue;
        found++;
        expect(s, `${file}: this offers an in-app deactivation without saying which app has it`).toMatch(/Duplex/);
      }
    }
    expect(found, 'the privacy page still offers Duplex users this choice').toBeGreaterThan(0);
  });

  /**
   * One sentence this detector flags is not a defect, and the owner has decided it stays. Do not "fix" it, and do not
   * raise it again: it is recorded here rather than hidden by a looser pattern, so the entry is an exact list — a NEW
   * false claim on that page still fails, and so does removing this one without deleting the entry.
   *
   * `threadprint/index.html` heads a card "No account, nothing stored". Both of the claims under it are true: there is
   * no account, and the conversation itself is never stored. What the heading compresses is the next sentence, which
   * says plainly what the browser does keep — "only which conversations you've unlocked and, for up to an hour while
   * you unlock one, its name". So the heading is a summary qualified one line below it, not a false claim.
   *
   * It matches only because of this file's shape rule: a universal negation next to a keeping verb with no named
   * object. The detector cannot read the body that qualifies the heading, which is the blind spot in the header above
   * working in the other direction — it over-reports as well as under-reports. Weighed and kept on 2026-12-05.
   */
  const KNOWN_AND_NOT_OURS: Record<string, string[]> = {
    'threadprint/index.html': ['No account, nothing stored'],
  };

  test.each(READABLE)('%s claims nothing false about what this site writes to a browser', (file) => {
    const text = readableText(file);
    expect(text.trim().length, file).toBeGreaterThan(40); // a scan of nothing proves nothing
    expect(falseStorageClaims(text), file).toEqual(KNOWN_AND_NOT_OURS[file] ?? []);
  });
});

/**
 * What the pages claim about WHEN AN UNLOCK CODE CAN BE SEEN.
 *
 * A third family, and the one this file had no opinion about at all until 2026-12-05: the detectors above cover what
 * the pages say is STORED and what they say is SENT, and nothing covered what they say is VISIBLE. That gap is why
 * `privacy/index.html` shipped, under "Your choices", the sentence "each product shows a code only while that
 * conversation or chat is open" — true when it was written, false from the moment Annexure's locked-chat prompt grew a
 * list of every unlock this browser holds. Two annexure pages had the same sentence deleted fifteen minutes earlier;
 * this one survived because the search that found them was for a phrasing and not for the claim.
 *
 * The claim is a RESTRICTION on where a code can be met, and the awkward part is that it is true of one product and
 * false of the other. Threadprint's app has one "Unlock code" button, on the conversation in front of you, enabled
 * only when that conversation is unlocked; Annexure has that and a list, offered when the open export matches no
 * unlock. So a blanket detector would force the pages to go vague about Threadprint, and saying Threadprint has a list
 * would be the same defect pointing the other way. The rule is therefore: a visibility restriction is a defect unless
 * the sentence is scoped to Threadprint by name, naming no other product and generalising over none.
 *
 * That exemption is held to a proof rather than trusted: `TRUE_OF_THREADPRINT_ONLY` below must pass as written AND be
 * flagged the moment the product name is swapped. A pattern loose enough to let both through would exempt the false
 * claim too, and the exemption would be doing nothing.
 *
 * The exemption's weakness, named rather than hidden: Threadprint's application source is in another repository, so
 * unlike the storage and send detectors above this one cannot hold its premise from code. If Threadprint ever grows a
 * list of its own, these patterns will keep passing a sentence that has become false. What they do guarantee is that
 * nobody writes the restriction about Annexure, or about "each product", or about no product in particular.
 */
describe('what the pages claim about when an unlock code can be seen', () => {
  const CODE = String.raw`(?:unlock codes?|codes?)`;
  /** Verbs for putting a code in front of someone, active. */
  const SHOW = String.raw`(?:shows?|showing|displays?|reveals?|offers?|lists?|gives?|see|sees|find|finds|get)`;
  /** The same as participles and adjectives, for "is shown", "is visible", "can be seen". */
  const SHOWN = String.raw`(?:shown|displayed|revealed|offered|listed|given|visible|available|seen|found|reachable|there)`;
  const ONLY = String.raw`(?:only|just|nothing but|solely|no more than)`;
  /** Negated showing, contractions included: there is no word boundary inside "doesn't", so "n't" stands alone. */
  const NOSHOW = String.raw`(?:\b(?:never|not|cannot|no way to|unable to)|n't)`;
  const VISIBILITY: RegExp[] = [
    // 0. "shows a code only while that conversation or chat is open", "displays a code just for the chat in front of you"
    new RegExp(String.raw`\b${SHOW}\s+(?:you\s+)?(?:a|the|its|your|each|every|all)?\s*${CODE}\b[^.!?\n]{0,30}\b${ONLY}\b`, 'i'),
    // 1. "a code is shown only while its own chat is open", "an unlock code can be seen only beside Export PDF"
    new RegExp(String.raw`\b${CODE}\b[^.!?\n]{0,25}\b(?:is|are|can be|could be|will be|gets?|stays?|becomes?)\s+(?:ever\s+)?${SHOWN}\b[^.!?\n]{0,20}\b${ONLY}\b`, 'i'),
    // 2. The restriction in front: "you can only see an unlock code while the chat is open".
    new RegExp(String.raw`\b${ONLY}\b[^.!?\n]{0,25}\b${SHOW}\b[^.!?\n]{0,25}${CODE}\b`, 'i'),
    // 3. A negated showing: "never shows a code for a chat you do not have open", "there is no way to see a code".
    //    The negator has to be next to the verb — at most two words — or "does not recognise it, and offers you the
    //    unlock codes this browser holds", which is the true sentence, would read as the claim.
    new RegExp(String.raw`${NOSHOW}\s+(?:\w+\s+){0,2}?${SHOW}\b[^.!?\n]{0,30}${CODE}\b`, 'i'),
    // 4. "shows no codes for other chats", "lists no other codes".
    new RegExp(String.raw`\b${SHOW}\s+(?:absolutely\s+)?no\s+(?:other\s+)?${CODE}\b`, 'i'),
    // 5. An exclusive place or occasion: "the only place a code appears is beside Export PDF".
    new RegExp(String.raw`\bthe (?:only|one) (?:place|way|time)\b[^.!?\n]{0,40}${CODE}\b|${CODE}\b[^.!?\n]{0,40}\bthe (?:only|one) (?:place|way|time)\b`, 'i'),
    // 6. The same claim as a loss: "the code cannot be reached", "if the export is gone, its codes are gone too".
    //    "cannot be" and not "can be": "a code can still be reached when the chat it belongs to cannot" is true.
    new RegExp(String.raw`\b${CODE}\b[^.!?\n]{0,40}\b(?:cannot be|can't be|can no longer be)\s+(?:seen|shown|reached|found|recovered|displayed|listed)\b|\b${CODE}\b[^.!?\n]{0,30}\b(?:is|are)\s+(?:then\s+)?(?:gone|lost|unreachable|unrecoverable|irrecoverable)\b`, 'i'),
    // 7. Scoped to the codes it will not show: "codes for other chats are never listed".
    new RegExp(String.raw`\b(?:no|other|another|the other)\b[^.!?\n]{0,25}${CODE}\b[^.!?\n]{0,30}\b(?:is|are)\s+(?:ever\s+)?(?:never\s+)?${SHOWN}\b|${CODE}\b[^.!?\n]{0,30}\b(?:is|are)\s+never\s+${SHOWN}\b`, 'i'),
  ];

  /**
   * Whether a sentence is a claim about Threadprint alone, where the restriction holds: it names Threadprint, names
   * Annexure nowhere, and generalises over no set of products. "each product", "both", "either app" all disqualify it,
   * which is what the shipped sentence said.
   */
  const GENERALISES = /\bAnnexure\b|\b(?:each|both|either|every|any|all)\s+(?:of\s+)?(?:our\s+)?(?:products?|apps?)\b|\bour apps\b|\bboth\b/i;
  const threadprintOnly = (s: string) => /\bThreadprint\b/i.test(s) && !GENERALISES.test(s);

  const visibilityOverclaims = (text: string) =>
    sentencesOf(text).filter((s) => !threadprintOnly(s) && VISIBILITY.some((re) => re.test(s)));
  const matchedBy = (s: string) => VISIBILITY.map((re, i) => (re.test(s) ? i : -1)).filter((i) => i >= 0);

  /** Every way the claim has been written here, and some it has not. All of these are false of Annexure. */
  const FALSE = [
    // privacy/index.html, as shipped, and the clause on its own
    'An unlock code belongs to one conversation or chat, not to you, so three unlocks mean three different codes, and each product shows a code only while that conversation or chat is open.',
    'Each product shows a code only while that conversation or chat is open.',
    // as deleted from the annexure pages by d0dbcae, fifteen minutes before the above shipped
    'A code is shown only while its own chat is open.',
    'Annexure shows a code only while that chat is open.',
    'Both products show a code only while that conversation or chat is open.',
    // other ways of saying it
    'You can only see an unlock code while the chat it belongs to is open.',
    'The code is visible only when the chat is open.',
    'Annexure only shows a code for the chat you have open.',
    'Each product displays a code just for the conversation in front of you.',
    'An unlock code can be seen only beside Export PDF.',
    'There is no way to see a code once the chat it belongs to is gone.',
    'Annexure never shows a code for a chat you do not have open.',
    'Annexure cannot show you a code for a chat it does not recognise.',
    'Annexure shows no codes for other chats.',
    'The only place a code appears is beside Export PDF.',
    'The one way to see a code is to open the chat it belongs to.',
    'Once you no longer have the export, the code cannot be reached.',
    'If the export is gone, its codes are gone too.',
    'Codes for other chats are never listed.',
    'An unlock code is never shown for a chat other than the one you have open.',
  ];

  /** True of Threadprint, which has no list: these pass only because they are scoped, and that is proved below. */
  const TRUE_OF_THREADPRINT_ONLY = [
    'Threadprint shows a code only while the conversation it belongs to is open.',
    'In Threadprint a code is shown only while the conversation it belongs to is open.',
  ];

  /** True as written, and none of them a visibility restriction. Every one is on a shipped page or about to be. */
  const TRUE = [
    "Save each unlock code before you clear this site's data in your browser, which is how you remove the stored Threadprint and Annexure unlocks.",
    'An unlock code belongs to one conversation or chat, not to you, so three unlocks mean three different codes.',
    'Threadprint shows you the code for the conversation you have open, and only once it is unlocked.',
    'Annexure shows an unlocked chat its own code beside "Export PDF".',
    'To see every code this browser holds at once, import an export Annexure does not recognise as unlocked and press "Unlock to export", which lists them all.',
    "If every export you hold is already unlocked there is no such list, so take each chat's code from beside \"Export PDF\" in turn.",
    'Pasting a whole code into the unlock page is what moves an unlock back.',
    'A code belongs to one chat, so a five chat key in use has a separate code for each chat it has unlocked.',
    'The codes cannot be used to find your chat anywhere else.',
    // The two long terms sentences that live next to this claim, both true, both near enough to be flagged by a loose pattern.
    'Annexure recognises a chat by what it contains rather than by a name, so a later export of it is normally recognised as the one you unlocked; if you leave it long enough that a new export has no messages in common with the one you paid for - WhatsApp limits how much of a long chat an export carries - Annexure no longer recognises it, and offers you the unlock codes this browser holds so that you can move an unlock onto the newer export; or you can write to us.',
    'For a chat that is unlocked, that is the code you see when you choose "Show unlock code", beside "Export PDF"; when you open a chat Annexure does not recognise, pressing "Unlock to export" offers instead every code this browser holds, so a code can still be reached when the chat it belongs to cannot.',
    'Annexure cannot tell which chat a code belongs to, so it moves the unlock wherever you paste it.',
    'The license key on its own does not move anything, it activates afresh.',
    'This is your unlock code. Save it somewhere safe, for example in an email to yourself.',
  ];

  it('flags the claim in every shape it has been written in, and some it has not', () => {
    // Collected rather than asserted one by one, so a run reports every gap at once instead of only the first.
    expect(FALSE.filter((s) => visibilityOverclaims(s).length === 0), 'these claims slipped past the detector').toEqual([]);
    expect(TRUE.filter((s) => visibilityOverclaims(s).length > 0), 'these true sentences were flagged').toEqual([]);
  });

  it('exempts a Threadprint-only claim, and the exemption is the only reason it passes', () => {
    for (const s of TRUE_OF_THREADPRINT_ONLY) {
      expect(visibilityOverclaims(s), s).toEqual([]);
      // Swap the product and the same sentence must be caught, or the exemption is doing nothing.
      const swapped = s.replace(/Threadprint/g, 'Annexure');
      expect(visibilityOverclaims(swapped), `the exemption, not the pattern, is what let this pass: ${swapped}`).not.toEqual([]);
    }
  });

  /**
   * Every pattern earns its place. `SHAPES` above shipped with an index that matched none of its 34 controls, so
   * deleting it left the suite green and nothing said whether it worked. Each pattern here must catch a control that
   * no other pattern catches: delete the pattern and that control slips, weaken it and this fails.
   */
  it('tests every pattern, and each one against a control only it catches', () => {
    const orphans = VISIBILITY.map((_, i) => i).filter(
      (i) => !FALSE.some((s) => { const m = matchedBy(s); return m.length === 1 && m[0] === i; }),
    );
    expect(orphans, 'these patterns catch no control of their own, so nothing proves they work').toEqual([]);
  });

  test.each(shipped)('%s does not restrict where an unlock code can be seen', (file) => {
    const text = textOfPage(file);
    expect(text.trim().length, file).toBeGreaterThan(40); // a scan of nothing proves nothing
    expect(visibilityOverclaims(text), file).toEqual([]);
  });
});

/**
 * Where the shipped pages link, resolved against the tree rather than trusted.
 *
 * This repository IS the deploy artefact: GitHub Pages serves it as it stands, so a link that does not resolve here is
 * a 404 on the live site the moment it is pushed. On 2026-12-05 four live links pointed at `/annexure/` — the product
 * tile and the footer on the home page, and the nav on the privacy policy and on the terms — and `git log --all -- annexure`
 * is empty: that directory has never existed in this repository. Pushing would have published a home page, a privacy
 * policy and a terms document advertising a product whose every page 404s, with the suite green, because nothing in
 * `tests/` had ever resolved a link.
 *
 * The pages are enumerated the way the storage scan enumerates them — by looking at the directory, so a page added
 * later is covered without being listed here.
 *
 * `PENDING` below is the part worth reading twice. `/annexure/` is knowingly broken until the task that copies the
 * built Annexure site in, so it is excused — and the excuse carries two assertions that retire it. An entry must still
 * be ABSENT from the tree, so the day the directory arrives this test goes red and the entry has to be deleted; and an
 * entry must still be LINKED from some page, so if the links go instead, it goes red the same way. An allowlist that
 * outlives its reason is how `unlock/` went stale for a month, and the only allowlist that cannot do that is one that
 * fails when its reason ends.
 */
describe('where the shipped pages link', () => {
  const isFile = (p: string): boolean => {
    try {
      return statSync(p).isFile();
    } catch {
      return false;
    }
  };

  /**
   * The repository paths that could serve an href, as Pages resolves one: a path ending in `/` is that directory's
   * `index.html`; a path without a trailing slash is either a file or a directory Pages serves an index from, which is
   * why `/terms` and `/terms/` both appear on these pages and both are accepted here.
   */
  const candidates = (from: string, href: string): string[] | null => {
    const path = href.replace(/[?#].*$/, '');
    if (path === '') return null; // "#pricing" with the fragment stripped: the page it is written on
    const base = href.startsWith('/')
      ? path.replace(/^\/+/, '')
      : posix.normalize(posix.join(dirname(from), path)).replace(/^\.\//, '');
    if (base === '' || base === '.') return ['index.html'];
    return base.endsWith('/') ? [`${base}index.html`] : [base, `${base}/index.html`];
  };

  /**
   * Every href on a shipped page, bucketed. Only `internal` is resolved against the tree; the other two are named
   * here, with their sizes asserted below, so the filter cannot quietly grow until it drops everything.
   *
   *  - `external`: anything carrying a scheme or a protocol-relative `//host`. On these pages that is
   *    `mailto:dev@aetrixfoundry.com` and `mailto:hello@orlo.email`, `https://github.com/bnimit/...`,
   *    `https://www.orlo.email`, `https://help.instagram.com/...`, `https://slack.com/downloads/mac`, the Product Hunt
   *    and macpip badge links, the Dodo Payments checkout link, the `data:image/svg+xml,...` inline favicons, and this
   *    site's own absolute `https://aetrixfoundry.com/…` URLs in the footer guide lists. None is a file in this tree.
   *  - `fragment`: `#main`, `#top`, `#pricing`, `#how`, `#guides`, `#install`, `#work`, `#principles`, `#proof`,
   *    `#what`, `#private` — each addressing the page it is written on.
   *  - `internal`: root-relative (`/privacy`, `/duplex/#install`, `/assets/duplex-icon.png`) and page-relative
   *    (`../app/index.html`, `sample/threadprint-sample.pdf`, `./style.css`). Both are resolved.
   */
  const scheme = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
  const links = shipped.flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/href="([^"]*)"/g)].map((m) => ({ file, href: m[1]! })),
  );
  const bucket = (href: string) => (scheme.test(href) ? 'external' : href.startsWith('#') ? 'fragment' : 'internal');
  const internal = links.filter((l) => bucket(l.href) === 'internal');

  /**
   * An href that is served, but not by a file at the path it resolves to. One entry: `unlock-src/index.html` is Vite's
   * build input rather than a served page, and Vite serves `unlock-src/public/` at the site root — so its `mark.svg`
   * is the file named below, and in the built `unlock/index.html` the same href resolves to `unlock/mark.svg` on its
   * own. Pinned to the real path, so this entry dies with the file instead of outliving it.
   */
  const SERVED_ELSEWHERE: Record<string, string> = {
    'unlock-src/index.html mark.svg': 'unlock-src/public/mark.svg',
  };

  /** Links knowingly broken, with the reason and the task that removes the entry. Asserted absent AND linked, below. */
  const PENDING: Record<string, string> = {
    '/annexure/':
      'Task 13 copies the built Annexure site into annexure/ and adds its sitemap entry. Until then the home page, the privacy policy and the terms all link a directory this repository does not contain.',
  };

  it('finds links on the pages it is meant to be reading, in the shapes it is meant to be reading them', () => {
    // A scan of nothing proves nothing: the real tree has over a hundred internal hrefs and over fifty external ones.
    expect(links.length).toBeGreaterThan(250);
    expect(internal.length).toBeGreaterThan(100);
    expect(links.filter((l) => bucket(l.href) === 'external').length).toBeGreaterThan(50);
    expect(internal.some((l) => l.href.startsWith('/'))).toBe(true);
    expect(internal.some((l) => !l.href.startsWith('/'))).toBe(true);
    // The resolver itself, on the shapes these pages use and one that must not be mistaken for a file.
    expect(candidates('index.html', '/privacy')).toEqual(['privacy', 'privacy/index.html']);
    expect(candidates('index.html', '/duplex/#install')).toEqual(['duplex/index.html']);
    expect(candidates('threadprint/index.html', '../privacy/')).toEqual(['privacy/index.html']);
    expect(candidates('index.html', '/')).toEqual(['index.html']);
    expect(candidates('index.html', '#pricing')).toBeNull();
    expect(isFile('privacy')).toBe(false); // a directory is not a page
    expect(isFile('privacy/index.html')).toBe(true);
  });

  test.each(shipped)('every internal link on %s resolves to a file in this tree', (file) => {
    const broken = internal
      .filter((l) => l.file === file)
      .filter((l) => {
        if (l.href in PENDING) return false;
        const elsewhere = SERVED_ELSEWHERE[`${l.file} ${l.href}`];
        if (elsewhere !== undefined) return !isFile(elsewhere);
        const paths = candidates(l.file, l.href);
        return paths !== null && !paths.some(isFile);
      })
      .map((l) => l.href);
    expect([...new Set(broken)], file).toEqual([]);
  });

  /**
   * The self-retiring half. Each excused link must still be broken and must still be linked, so the entry cannot
   * outlive either half of its reason: the directory arriving fails the first, the links going fails the second, and
   * both failures say to delete the entry rather than letting it pass forever.
   */
  it('still needs every PENDING entry: each is absent from the tree, and each is still linked from a page', () => {
    for (const [href, why] of Object.entries(PENDING)) {
      const paths = candidates('index.html', href) ?? [];
      expect(paths.filter(isFile), `${href} is in the tree now, so delete this PENDING entry: ${why}`).toEqual([]);
      expect(
        internal.filter((l) => l.href === href).map((l) => l.file),
        `nothing links ${href} any more, so delete this PENDING entry: ${why}`,
      ).not.toEqual([]);
    }
  });
});
