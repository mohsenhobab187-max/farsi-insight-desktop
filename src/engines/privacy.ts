/**
 * Privacy & PII Masking Engine (Section 15)
 * Masks Iranian phone numbers, national IDs, bank card numbers, and email addresses in exported/public reports.
 */
export function maskPii(text: string): string {
  if (!text) return text;
  return text
    // Iranian mobile numbers (09xxxxxxxxx or +989xxxxxxxxx)
    .replace(/(\+98|0098|0)?9[0-9۰-۹]{2}[\s\-]?[0-9۰-۹]{3}[\s\-]?[0-9۰-۹]{4}/g, '[شماره تماس محرمانه]')
    // 16-digit bank card numbers
    .replace(/\b[0-9۰-۹]{4}[\s\-]?[0-9۰-۹]{4}[\s\-]?[0-9۰-۹]{4}[\s\-]?[0-9۰-۹]{4}\b/g, '[شماره کارت محرمانه]')
    // 10-digit national IDs
    .replace(/\b[0-9۰-۹]{10}\b/g, '[کد ملی/شناسه محرمانه]')
    // Email addresses
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[ایمیل محرمانه]');
}
