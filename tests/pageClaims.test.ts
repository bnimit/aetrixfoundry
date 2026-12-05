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
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, test } from 'vitest';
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
  String.raw`(?:stor(?:e|es|ed|ing|age)|sav(?:e|es|ed|ing)|kept|keep(?:s|ing)?|writ(?:e|es|ten|ing)|wrote|cach(?:e|es|ed|ing)|persist\w*|remember\w*|retain\w*|recorded|recording|logged|held)`;
// Not here: "records" and "holds", which are as often about a page or a document ("nothing that records where it came
// from", "the page that holds your conversation"). "holds nothing" is caught by its own shape below.
// "no cookie" and "nothing is uploaded" are deliberately NOT here: the first is still true, and neither is a claim about keeping.
//
// A claim that names what it is about is a true claim, and these pages are full of them: "we keep no copy of them",
// "no copy of the chat is cached". So a copy, a record or a history only counts when it is scoped to nothing named.
const SCOPED = String.raw`of\s+(?:them|it|those|these|(?:the|your|this|that|any|our)\s+(?:chats?|exports?|imports?|messages?|conversations?|photographs?|downloads?|pdfs?|files?|documents?))`;
const NOTHING = String.raw`(?:nothing|none|nowhere|no data|no information|no trace|no storage|no local storage|no browser storage|no (?:copy|copies|records?|history)(?!\s+${SCOPED}))`;
// The objects that leave a keeping claim universal. A named object ("your full payment card details", "the export")
// scopes the claim and is left alone; none of these scope anything.
const ANY_OBJECT = String.raw`(?:anything|any\b|a thing|a trace|anywhere|(?:your |the |all )?(?:data|information)\b)`;
const WHERE = String.raw`(?:to|in|into|on)\s+(?:your|the)\s+(?:browser|local\s?storage|session\s?storage|device|computer|machine|disk|hard drive)`;
const SHAPES: RegExp[] = [
  // "Nothing is kept", "nothing about it is stored", "stored nowhere".
  // `(?!\s+to\s+)` is a clause guard: "there is nothing to sign up for, and your conversation is never stored" is two
  // claims, the first about accounts and the second scoped to the conversation, and neither is the claim being hunted.
  new RegExp(String.raw`\b${NOTHING}(?!\s+to\s+)\b[^.!?\n]{0,80}\b${KEEP_VERB}\b`, 'i'),
  // "keeps nothing between visits", "kept absolutely nothing". The gap is short on purpose: the universal negation has
  // to be this verb's own object. "our apps keep your data on your own device, none of them contain analytics" puts a
  // "none" within a sentence of a "keep" and claims nothing at all about storage.
  new RegExp(String.raw`\b${KEEP_VERB}\b[^.!?\n]{0,12}\b${NOTHING}\b`, 'i'),
  // "does not store anything", "never saves any data", "does not write to your browser".
  // A negated keep verb over an object that scopes nothing. There is no word boundary inside "doesn't", so the negator
  // is "n't" on its own, not \bn't: the first version of this shape could never match a contraction.
  new RegExp(String.raw`(?:\b(?:never|not|no longer|will not)|n't)\s+(?:\w+\s+){0,2}?(?:store|save|keep|write|cache|remember|retain|record|log|persist)s?\s+(?:${ANY_OBJECT}|${WHERE})`, 'i'),
  // The same with a participle and a universal object ("is never kept anywhere", "not stored any data").
  /(?:\b(?:never|not|no longer)|n't)\s+(?:\w+\s+){0,2}?(?:stored|saved|kept|written|cached|remembered|retained|recorded|logged|persisted)\s+(?:anything|any\b|a thing|your data|your information|data\b|information\b|a trace|anywhere)/i,
  // "keeps no files", "stores no personal data": a keep verb straight onto "no", unless the "no" is scoped.
  new RegExp(String.raw`\b(?:stores?|keeps?|saves?|retains?|caches?|writes?)\s+(?:absolutely\s+)?no\b(?![^.!?]{0,25}\b${SCOPED})`, 'i'),
  /\bzero\s+(?:data|storage|retention|persistence|logs?|cookies?)\b/i,
  // "your data is not stored", "everything is never saved": a universal subject, where "the chat is never stored" names one
  new RegExp(String.raw`\b(?:anything|everything|any data|your data|all data|your information|all information)\b[^.!?\n]{0,40}\b(?:is|are|gets?|stays?)\s+(?:never|not)\s+${KEEP_VERB}\b`, 'i'),
  // The idioms for the same claim. "leaves no trace" is about the browser here; WhatsApp's view-once media leaves no trace in an export, and that is true.
  /\bleaves? no trace\b[^.!?\n]{0,30}\b(?:browser|device|computer|machine|tab)\b|\b(?:holds?|retains?|keeps?)\s+(?:absolutely\s+)?nothing\b|\b(?:leaves?|left)\s+nothing\b|\bnothing\s+(?:is\s+)?(?:left\s+)?(?:behind|remains?)\b|\bstateless\b|\bephemeral\b|\bforgets? everything\b|\bnowhere for\b/i,
  /\b(?:does not|doesn't|do not|don't|never)\s+use\s+(?:your\s+)?(?:browser|local)\s+storage\b/i,
  /\bwithout\s+(?:storing|saving|keeping|writing|caching)\b/i,
  /\b(?:stays?|lives?|exists?)\s+(?:only\s+)?(?:entirely\s+)?in\s+(?:the|your)\s+(?:browser\s+)?(?:tab|memory)\b/i,
];

const falseStorageClaims = (text: string) => sentencesOf(text).filter((s) => SHAPES.some((re) => re.test(s)));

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
    ];
    for (const sentence of FALSE) expect(falseStorageClaims(sentence), sentence).not.toEqual([]);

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
    for (const sentence of TRUE) expect(falseStorageClaims(sentence), sentence).toEqual([]);
  });

  /**
   * One claim this detector found on its first run is older than Annexure and belongs to another product's page, so
   * fixing it was not this change's to make. It is recorded here rather than hidden by a looser pattern: the entry is
   * an exact list, so a NEW false claim on that page fails, and so does removing this one without deleting the entry.
   *
   * `threadprint/index.html` heads a card "No account, nothing stored" and then, in the card's own body, says what is
   * stored: "This browser keeps only which conversations you've unlocked and, for up to an hour while you unlock one,
   * its name." The heading was already false before Annexure existed, for Threadprint's own unlocks.
   */
  const KNOWN_AND_NOT_OURS: Record<string, string[]> = {
    'threadprint/index.html': ['No account, nothing stored'],
  };

  test.each(shipped)('%s claims nothing false about what this site writes to a browser', (file) => {
    expect(falseStorageClaims(textOfPage(file)), file).toEqual(KNOWN_AND_NOT_OURS[file] ?? []);
  });
});
