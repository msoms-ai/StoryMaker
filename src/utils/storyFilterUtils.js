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
