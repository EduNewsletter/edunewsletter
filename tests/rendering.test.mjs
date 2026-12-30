import test from 'node:test';
import assert from 'node:assert/strict';
import { readIssue, renderHtml, renderMarkdown } from '../scripts/lib/newsletter.mjs';

for (const [name, firstSection, secondSection] of [
  ['edu', 'news', 'studies'],
  ['material', 'teaching-material', 'oer'],
]) {
  test(`${name}: Inhalte, Reihenfolge und Sonderzeichen in beiden Formaten`, async () => {
    const issue = await readIssue(new URL(`../examples/${name}-example.json`, import.meta.url));
    issue.intro = 'Einleitung $& <Text> & mehr';
    issue.closing = 'Abschluss $&';
    const original = issue.entries[0];
    original.title = 'Neu [Titel] & <Text>';
    original.source = 'Quelle *eins*';
    original.url = 'https://example.org/a_(b)?x=1&y=2';
    original.summary = 'Zusammenfassung mit <b>HTML</b> und [Markdown] für die redaktionelle Prüfung.';
    original.relevance = 'Nutzen für Lehrkräfte & Unterricht.';
    original.image = { url: 'https://example.org/bild_(a).png', alt: 'Bild [eins]', caption: 'Bild & Quelle' };
    const older = { ...structuredClone(original), title: 'Älterer Eintrag', url: 'https://example.org/alt', publishedAt: '2026-01-01' };
    const other = { ...structuredClone(original), section: secondSection, title: 'Zweite Kategorie', url: 'https://example.org/zweite' };
    issue.entries = [other, older, original];
    assert.equal(original.section, firstSection);
    const html = await renderHtml(issue);
    const md = renderMarkdown(issue);
    for (const output of [html, md]) {
      assert.ok(output.indexOf('Neu ') < output.indexOf('Älterer Eintrag'));
      assert.ok(output.indexOf('Älterer Eintrag') < output.indexOf('Zweite Kategorie'));
      assert.ok(output.includes('Relevanz:'));
      assert.ok(output.includes('Bild &amp; Quelle'));
      assert.ok(output.includes('https://edunewsletter.de/quellen/'));
    }
    assert.ok(html.includes('Einleitung $&amp; &lt;Text&gt; &amp; mehr'));
    assert.ok(html.includes('Abschluss $&amp;'));
    assert.ok(html.includes('href="https://example.org/a_(b)?x=1&amp;y=2"'));
    assert.ok(html.includes('alt="Bild [eins]"'));
    assert.ok(html.includes('&lt;b&gt;HTML&lt;/b&gt;'));
    assert.ok(md.includes('[Neu \\[Titel\\] &amp; &lt;Text&gt;](https://example.org/a_%28b%29?x=1&y=2)'));
    assert.ok(md.includes('![Bild \\[eins\\]](https://example.org/bild_%28a%29.png)'));
    assert.ok(md.includes('Quelle \\*eins\\*'));
    assert.ok(md.includes('&lt;b&gt;HTML&lt;/b&gt;'));
    if (name === 'material') {
      for (const value of ['Fach:', 'Stufe:', 'Materialtyp:', 'Lizenz:', 'Zugang:']) {
        assert.ok(html.includes(value));
        assert.ok(md.includes(value));
      }
      assert.ok(html.includes('CC BY 4.0'));
      assert.ok(md.includes('CC BY 4\\.0'));
      assert.ok(html.includes('Maßgeblich sind die Angaben der jeweiligen Originalquelle.'));
      assert.ok(md.includes('Maßgeblich sind die Angaben der jeweiligen Originalquelle.'));
    }
  });
}

test('Vorlagenplatzhalter in Eingaben bleiben Text', async () => {
  const issue = await readIssue(new URL('../examples/edu-example.json', import.meta.url));
  issue.intro = 'Wörtlich {{SECTIONS}} und $&';
  const html = await renderHtml(issue);
  assert.ok(html.includes('Wörtlich {{SECTIONS}} und $&amp;'));
  assert.ok(html.includes('<h2>News und Entwicklungen</h2>'));
});
