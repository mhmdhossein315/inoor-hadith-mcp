import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeArabicPersian, resolveSpeakerId } from "../dist/constants.js";
import { decodeHtmlEntities, parseHadithXml, stripHtml } from "../dist/parser.js";

describe("parser & normalization", () => {
  it("decodes HTML entities including numeric and named", () => {
    assert.equal(decodeHtmlEntities("A &amp; B &laquo;C&raquo; &#1777; &#x0661;"), "A & B «C» ۱ ١");
  });

  it("parses <Document>, <Narrator>, and <Ayah> tags cleanly", () => {
    const raw =
      '<Hadith><Document><Narrator>عِدَّةٌ مِنْ أَصْحَابِنَا</Narrator> عَنْ <Narrator>أَحْمَدَ بْنِ مُحَمَّدٍ</Narrator> عَنْ <Exporter><Innocent>أَبِي اَلْحَسَنِ عَلَيْهِ اَلسَّلاَمُ</Innocent></Exporter> : </Document> فِي قَوْلِهِ <Ayah WordIndex="1-9" Soreh="72" Name="الجن" Ayah="18">وَ أَنَّ اَلْمَسَاجِدَ لِلَّهِ</Ayah> قَالَ هُمُ اَلْأَوْصِيَاءُ.</Hadith>';

    const parsed = parseHadithXml(raw);
    assert.deepEqual(parsed.narrators, ["عِدَّةٌ مِنْ أَصْحَابِنَا", "أَحْمَدَ بْنِ مُحَمَّدٍ"]);
    assert.ok(parsed.sanad?.includes("عِدَّةٌ مِنْ أَصْحَابِنَا"));
    assert.ok(!parsed.matn.includes("عِدَّةٌ مِنْ أَصْحَابِنَا"));
    assert.ok(parsed.matn.includes("«وَ أَنَّ اَلْمَسَاجِدَ لِلَّهِ» (الجن: 18)"));
    assert.equal(parsed.quranReferences.length, 1);
    assert.equal(parsed.quranReferences[0].surah, "الجن");
    assert.equal(parsed.quranReferences[0].ayah, "18");
  });

  it("strips HTML tags and preserves paragraph breaks", () => {
    const text = stripHtml("<Translation><P>سطر اول</P><P>سطر دوم<br/>ادامه</P></Translation>");
    assert.equal(text, "سطر اول\nسطر دوم\nادامه");
  });

  it("normalizes Arabic and Persian characters", () => {
    assert.equal(normalizeArabicPersian("اَلْكِتَابُ الْيَوْمَ"), normalizeArabicPersian("الکتاب الیوم"));
    assert.equal(normalizeArabicPersian("فَاطِمَةُ"), normalizeArabicPersian("فاطمه"));
  });

  it("resolves speaker IDs across Persian, Arabic, English, and numeric inputs", () => {
    assert.equal(resolveSpeakerId(1)?.id, 1);
    assert.equal(resolveSpeakerId("امام علی")?.id, 1);
    assert.equal(resolveSpeakerId("امیرالمومنین")?.id, 1);
    assert.equal(resolveSpeakerId("Imam Ali")?.id, 1);
    assert.equal(resolveSpeakerId("پیامبر")?.id, 14);
    assert.equal(resolveSpeakerId("امام صادق")?.id, 6);
    assert.equal(resolveSpeakerId("حضرت زهرا")?.id, 15);
    assert.equal(resolveSpeakerId("999"), null);
  });
});
