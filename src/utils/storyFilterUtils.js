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

const BILINGUAL_SEARCH_ALIASES = {
  fisherman: ['صياد', 'سمكه', 'سمك'],
  space: ['فضاء', 'كوكب', 'قمر', 'نجوم'],
  layla: ['ليلي'],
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
 * Shared bilingual search matcher across title (AR/EN/string), author, category,
 * slides text, and common EN<->AR story keywords.
 */
export function storyMatchesSearch(story, rawQuery) {
  const q = normalizeSearchText(rawQuery);
  if (!q) return true;

  const haystackParts = [
    typeof story?.name === 'string' ? story.name : '',
    story?.name?.ar || '',
    story?.name?.en || '',
    story?.title || '',
    story?.authorName || '',
    story?.category || '',
    ...(Array.isArray(story?.slides) ? story.slides.map((s) => `${s?.title || ''} ${s?.text || ''}`) : [])
  ];
  const haystack = normalizeSearchText(haystackParts.join(' '));
  if (haystack.includes(q)) return true;

  // Check bilingual keyword aliases (e.g. English "Fisherman" matching Arabic "الصياد")
  const tokens = q.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    const aliases = BILINGUAL_SEARCH_ALIASES[token];
    if (aliases && aliases.some((alias) => haystack.includes(normalizeSearchText(alias)))) {
      return true;
    }
  }
  return false;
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
