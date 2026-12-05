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
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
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

/** Every page the site serves, plus the source of the one page that is built. */
const shipped = htmlUnder('.');
const textOfPage = (f: string) => visibleText(readFileSync(f, 'utf8'));

describe('what the shipped pages say about storage', () => {
  it('enumerates the pages by looking, and finds the legal pages, the home page, every product page and the unlock page', () => {
    expect(shipped).toEqual(expect.arrayContaining([
      'index.html', 'privacy/index.html', 'terms/index.html',
      'threadprint/index.html', 'duplex/index.html',
      'unlock-src/index.html', 'unlock/index.html',
    ]));
    // A scan of nothing proves nothing.
    for (const f of shipped) expect(textOfPage(f).trim().length, f).toBeGreaterThan(40);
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
    ];
    // Collected rather than asserted one by one, so a run reports every gap at once instead of only the first.
    expect(FALSE.filter((s) => falseStorageClaims(s).length === 0), 'these claims slipped past the detector').toEqual([]);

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
   * Not read: `unlock/`, the built page. It still carries the old sentence in its bundle until it is rebuilt, and a
   * test that failed on committed build output would be failing for something no edit here can fix.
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

    /** The copy in a TypeScript page: string and template literals, long enough to be a sentence rather than a key. */
    const copyOf = (code: string) => {
      const stripped = code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:"'`\\])\/\/.*$/gm, '$1');
      return [...stripped.matchAll(/"([^"\n]{12,})"|'([^'\n]{12,})'|`([^`]{12,})`/g)]
        .map((m) => (m[1] ?? m[2] ?? m[3] ?? '').replace(/\$\{[^}]*\}/g, ' ').replace(/\s+/g, ' ').trim())
        .join('\n');
    };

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

    const sources = [...shipped, 'unlock-src/page.ts'];
    test.each(sources)('%s does not say the unlock page sends only the licence key', (file) => {
      const text = file.endsWith('.ts') ? copyOf(readFileSync(file, 'utf8')) : textOfPage(file);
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

  test.each(shipped)('%s claims nothing false about what this site writes to a browser', (file) => {
    expect(falseStorageClaims(textOfPage(file)), file).toEqual(KNOWN_AND_NOT_OURS[file] ?? []);
  });
});
