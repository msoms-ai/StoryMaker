/**
 * Single canonical package catalogue shared by backend (server.js) and
 * frontend (PackagesPricingPage, TermsPage, RefundsPage).
 */
export const PACKAGES_CATALOG = [
  {
    id: 'pack_20',
    storiesCount: 20,
    price: 29,
    currency: 'AED',
    popular: false,
    expires: false,
    hasFreeTrial: false,
    title: { ar: 'باقة الانطلاق', en: 'Starter Pack' },
    subtitle: { ar: '20 قصة تفاعلية متكاملة', en: '20 Full Interactive Stories' },
    badge: null,
    features: [
      { ar: 'توليد 20 قصة كاملة بالذكاء الاصطناعي', en: 'Generate 20 complete AI stories' },
      { ar: 'رسوم ملونة خشبية فائقة الدقة لكل مشهد', en: 'HD colored pencil illustrations for each scene' },
      { ar: 'سرد صوتي طبيعي معبر ونقي', en: 'Natural, expressive studio voice narration' },
      { ar: 'حفظ ونشر غير محدود في المكتبة', en: 'Unlimited saving & publishing in library' }
    ]
  },
  {
    id: 'pack_50',
    storiesCount: 50,
    price: 59,
    currency: 'AED',
    popular: true,
    expires: false,
    hasFreeTrial: false,
    title: { ar: 'باقة المعلم المبدع', en: 'Creative Teacher Pack' },
    subtitle: { ar: '50 قصة تفاعلية مميزة', en: '50 Premium Interactive Stories' },
    badge: { ar: 'الأكثر طلباً واختياراً ⭐', en: 'Most Popular Choice ⭐' },
    features: [
      { ar: 'توليد 50 قصة كاملة بالذكاء الاصطناعي', en: 'Generate 50 complete AI stories' },
      { ar: 'توفير أكثر من 40% مقارنة بالباقة الفردية', en: 'Save over 40% compared to basic tier' },
      { ar: 'أولوية معالجة فورية للصور والأصوات', en: 'Priority instant image & audio generation' },
      { ar: 'استخراج النصوص بدقة من الكتب وملفات PDF', en: 'Smart text extraction from books & PDFs' },
      { ar: 'لوحة استعراض وقراءة تفاعلية للطلاب', en: 'Interactive classroom reading viewer' }
    ]
  },
  {
    id: 'pack_100',
    storiesCount: 100,
    price: 99,
    currency: 'AED',
    popular: false,
    expires: false,
    hasFreeTrial: false,
    title: { ar: 'باقة المدارس والمؤسسات', en: 'Schools & Institutions Pack' },
    subtitle: { ar: '100 قصة للمناهج والأنشطة', en: '100 Stories for Classrooms' },
    badge: { ar: 'القيمة الفضلى للمدارس 🏫', en: 'Best Value for Schools 🏫' },
    features: [
      { ar: 'توليد 100 قصة تفاعلية بالكامل', en: 'Generate 100 full interactive stories' },
      { ar: 'أفضل سعر للقصة الواحدة (أقل من 1 درهم)', en: 'Best cost per story (< 1 AED per story)' },
      { ar: 'سرد صوتي عربي فصيح متوافق مع المناهج', en: 'Curriculum-aligned natural narration' },
      { ar: 'رسوم شخصيات متطابقة طوال مشاهد القصة', en: 'Strict character consistency across all scenes' },
      { ar: 'دعم فني مخصص للمؤسسات التعليمية', en: 'Dedicated educational institution support' }
    ]
  }
];

export function formatStoryCountLabel(count, lang = 'en') {
  const n = Number(count) || 0;
  if (lang === 'ar') {
    if (n === 1) return 'قصة واحدة';
    if (n === 2) return 'قصتان';
    if (n >= 3 && n <= 10) return `${n} قصص`;
    return `${n} قصة`;
  }
  return n === 1 ? '1 story' : `${n} stories`;
}
