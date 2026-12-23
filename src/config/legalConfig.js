/**
 * Single canonical legal entity & contact configuration used across
 * Privacy, Terms, Refunds, About, Contact, and the site footer.
 */
export const LEGAL_ENTITY = {
  name: {
    ar: 'MSOMS Ai (FZE)',
    en: 'MSOMS Ai (FZE)'
  },
  licenseNumber: '20462',
  decree: {
    ar: 'المرسوم الأميري رقم 38 لسنة 2016',
    en: 'Emiri Decree No. 38 of 2016'
  },
  address: {
    ar: 'مكتب AI SPARK، الطابق الأول، مبنى C-C01-266، مجمع الشارقة للبحوث والتكنولوجيا والابتكار (SRTIP)، الشارقة، الإمارات العربية المتحدة',
    en: 'AI SPARK Office, Level 1, Block C-C01-266, Sharjah Research, Technology and Innovation Park (SRTIP), Sharjah, United Arab Emirates'
  },
  governingLaw: {
    ar: 'دولة الإمارات العربية المتحدة (الشارقة / المنطقة الحرة SRTIP)',
    en: 'United Arab Emirates (Sharjah / SRTIP Free Zone)'
  },
  emails: {
    support: 'support@msoms.ai',
    feedback: 'feedback@msoms.ai',
    contact: 'contact_us@msoms.ai'
  }
};

export function formatRoleLabel(role, lang = 'ar') {
  if (role === 'Admin') return lang === 'ar' ? 'مدير النظام' : 'Administrator';
  if (role === 'Story Maker') return lang === 'ar' ? 'صانع القصص (المعلم)' : 'Story Maker (Teacher)';
  return lang === 'ar' ? 'مؤلف القصص' : 'Story Creator';
}
