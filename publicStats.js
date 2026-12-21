/**
 * Shared public-stats & story-access helpers (single source of truth).
 * Ensures Homepage, About, and Library totals count ONLY published stories.
 */

export function getPublishedStories(db) {
  return (db?.stories || []).filter((s) => s && s.status === 'published');
}

export function getPublishedPublicStats(db) {
  const published = getPublishedStories(db);
  const users = db?.users || [];
  const categories = db?.categories || [];

  const totalStories = published.length;
  const totalSlides = published.reduce(
    (acc, story) => acc + (story.slidesCount || story.slides?.length || 0),
    0
  );
  const totalAiGeneratedStories = published.filter((s) => s.isAiGenerated === true).length;
  const totalConvertedStories = totalStories - totalAiGeneratedStories;
  const totalMinutesVoice = Math.round(totalSlides * 0.25);

  const activeCategoryIds = new Set(published.map((s) => s.category).filter(Boolean));
  const categoriesCount = categories.filter((c) => activeCategoryIds.has(c.id)).length;

  return {
    totalStories,
    publishedStories: totalStories,
    categoriesCount,
    totalSlides,
    totalUsers: users.length,
    totalAiGeneratedStories,
    totalConvertedStories,
    totalMinutesVoice
  };
}

export function canUserAccessStory(story, requester) {
  if (!story) return false;
  if (story.status === 'published') return true;
  if (!requester) return false;
  const isOwner = String(requester.id) === String(story.authorId || story.userId);
  const isAdmin = requester.role === 'Admin';
  return isOwner || isAdmin;
}
