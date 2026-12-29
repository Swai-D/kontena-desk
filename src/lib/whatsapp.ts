/**
 * Builds a click-to-chat WhatsApp link (no API or account needed: the dispatcher's own WhatsApp
 * opens with the message ready to send). Returns null when the phone number doesn't look valid.
 * Tanzanian numbers written as 07xx / 06xx / +255… are all accepted.
 */
export function whatsappLink(phone: string | null | undefined, text: string): string | null {
  let digits = (phone ?? "").replace(/[^\d]/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (/^0[67]\d{8}$/.test(digits)) digits = "255" + digits.slice(1);
  if (!/^\d{10,15}$/.test(digits)) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** A WhatsApp link with the message ready but no recipient: the person picks who to send it to. */
export function whatsappShareLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
