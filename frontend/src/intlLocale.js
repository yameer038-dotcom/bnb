// One way to write dates and numbers in each language (E2E-13). Arabic uses the Syrian month names (كانون الأول)
// and Western digits (3), like the prices: before, the house rules showed ٣ and كانون الأول while reviews showed
// ديسمبر and prices 3, sometimes on one page.
export const intlLocale = (lang) => (lang === 'ar' ? 'ar-SY-u-nu-latn' : lang)
