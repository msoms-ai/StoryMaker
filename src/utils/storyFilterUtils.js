/**
 * Normalize text for bilingual search: strips Arabic diacritics (tashkeel),
 * tatweel, and normalizes alef/ya/ta-marbuta forms so "الصياد" matches "اَلصَّيَّادُ".
 */
export function normalizeSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

const BILINGUAL_TITLE_ALIASES = {
  fisherman: ['صياد', 'سمكه'],
  space: ['فضاء', 'فضائي', 'كوكب', 'قمر', 'نجوم'],
  layla: ['ليلى', 'ليلي', 'ليلا', 'لايلا', 'لولا'],
  goat: ['عنزه', 'ماعز', 'جدي'],
  turtle: ['سلحفاه'],
  star: ['نجمه', 'نجم'],
  adventure: ['مغامره', 'مغامرات'],
  treasure: ['كنز'],
  forest: ['غابه'],
  lion: ['اسد'],
  rabbit: ['ارنب'],
  cat: ['قطه', 'قط'],
  bird: ['عصفور', 'طائر']
};

/**
 * Score a story against a search query:
 * - 120: literal match in title (AR/EN/string)
 * - 90: bilingual alias match in title/tags/category
 * - 50: literal match in tags/category/author
 * - 10: literal match in slide text (no alias expansion on body text to avoid noise)
 * - 0: no match
 */
export function scoreStorySearchMatch(story, rawQuery) {
  const q = normalizeSearchText(rawQuery);
  if (!q) return 1;

  const titleText = normalizeSearchText(
    [
      typeof story?.name === 'string' ? story.name : '',
      story?.name?.ar || '',
      story?.name?.en || '',
      story?.title || ''
    ].join(' ')
  );

  if (titleText.includes(q)) return 120;

  const characterNames = Array.isArray(story?.characters)
    ? story.characters.map((c) => (typeof c === 'string' ? c : (c?.name || ''))).join(' ')
    : (typeof story?.characters === 'string' ? story.characters : '');

  const tagsAndCat = normalizeSearchText(
    [
      ...(Array.isArray(story?.tags) ? story.tags : []),
      ...(Array.isArray(story?.keywords) ? story.keywords : []),
      story?.category || '',
      characterNames
    ].join(' ')
  );

  const titleAndTags = `${titleText} ${tagsAndCat}`.trim();
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 0) {
    const allTokensMatchTitleOrTags = tokens.every((token) => {
      if (titleAndTags.includes(token)) return true;
      const aliases = BILINGUAL_TITLE_ALIASES[token];
      return Boolean(aliases && aliases.some((alias) => titleAndTags.includes(normalizeSearchText(alias))));
    });
    if (allTokensMatchTitleOrTags) return 90;
  }

  const authorText = normalizeSearchText(story?.authorName || '');
  if (tagsAndCat.includes(q) || authorText.includes(q)) return 50;

  const bodyText = normalizeSearchText(
    (Array.isArray(story?.slides) ? story.slides : [])
      .map((s) => `${s?.title || ''} ${s?.text || ''}`)
      .join(' ')
  );
  if (bodyText.includes(q)) return 10;

  return 0;
}

export function storyMatchesSearch(story, rawQuery) {
  return scoreStorySearchMatch(story, rawQuery) > 0;
}

export function filterAndRankStories(stories, rawQuery) {
  const q = normalizeSearchText(rawQuery);
  if (!q) return stories;
  return (stories || [])
    .map((story) => ({ story, score: scoreStorySearchMatch(story, q) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.story);
}

/**
 * Resolve age band ('3-5' | '6-8' | '9-12') from explicit ageGroup,
 * difficulty, or average words/slides when legacy stories lack ageGroup.
 */
export function resolveStoryAgeGroup(story) {
  if (!story) return '6-8';
  const explicit = String(story.ageGroup || '').trim();
  if (explicit === '3-5' || explicit === '6-8' || explicit === '9-12') {
    return explicit;
  }

  const diff = String(story.difficulty || '').toLowerCase();
  if (diff.includes('beginner') || diff.includes('easy')) return '3-5';
  if (diff.includes('advanced') || diff.includes('hard')) return '9-12';

  const slides = Array.isArray(story.slides) ? story.slides : [];
  if (slides.length > 0) {
    const totalWords = slides.reduce((sum, s) => {
      const words = String(s?.text || '').trim().split(/\s+/).filter(Boolean).length;
      return sum + words;
    }, 0);
    const avgWords = totalWords / slides.length;
    if (avgWords < 16 || slides.length <= 4) return '3-5';
    if (avgWords > 40 || slides.length >= 8) return '9-12';
  }
  return '6-8';
}
