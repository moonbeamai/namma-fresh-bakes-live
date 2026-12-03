import {
  buildUpiPaymentLink,
  DEFAULT_BAKERY_UPI_ID,
  DEFAULT_CREDIT_PERIOD_DAYS,
} from "@/lib/creditReminders";

export type NudgeLanguage = "kn" | "hi" | "en";

export interface BuildWhatsAppKhataNudgeInput {
  retailerName: string;
  balanceInr: number;
  recentItemsSummary?: string;
  language?: NudgeLanguage;
  phone?: string;
  bakeryUpiId?: string;
  creditPeriodDays?: number;
  daysElapsed?: number;
  daysRemaining?: number;
}

export interface WhatsAppKhataNudgeResult {
  language: NudgeLanguage;
  message: string;
  whatsappUrl: string;
  upiPaymentLink: string;
  normalizedPhoneDigits: string;
}

export function normalizeWhatsAppDigits(phone?: string): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsAppKhataNudge(
  input: BuildWhatsAppKhataNudgeInput
): WhatsAppKhataNudgeResult {
  const retailerName = input.retailerName.trim() || "Valued Partner";
  const amount = Math.max(0, Math.round(input.balanceInr || 0));
  const formattedBalance = `₹${amount.toLocaleString("en-IN")}`;
  const context = input.recentItemsSummary?.trim() ?? "";
  const language: NudgeLanguage =
    input.language === "hi" || input.language === "en" ? input.language : "kn";

  const periodDays = input.creditPeriodDays ?? DEFAULT_CREDIT_PERIOD_DAYS;
  const hasCountdown =
    amount > 0 &&
    typeof input.daysElapsed === "number" &&
    typeof input.daysRemaining === "number";

  const effectiveUpiId =
    input.bakeryUpiId !== undefined
      ? input.bakeryUpiId.trim()
      : DEFAULT_BAKERY_UPI_ID;

  const upiPaymentLink = buildUpiPaymentLink({
    bakeryUpiId: effectiveUpiId,
    retailerName,
    amountInr: amount,
  });

  let message = "";

  if (language === "kn") {
    const contextPart = context ? ` (${context})` : "";
    const cyclePart = hasCountdown
      ? input.daysRemaining! < 0
        ? ` ನಿಮ್ಮ ${periodDays} ದಿನಗಳ ಕ್ರೆಡಿಟ್ ಅವಧಿ ${Math.abs(
            input.daysRemaining!
          )} ದಿನ ಮೀರಿದೆ (ದಿನ ${input.daysElapsed}/${periodDays}).`
        : input.daysRemaining === 0
        ? ` ನಿಮ್ಮ ${periodDays} ದಿನಗಳ ಕ್ರೆಡಿಟ್ ಅವಧಿ ಇಂದು ಪೂರ್ಣಗೊಳ್ಳುತ್ತದೆ (ದಿನ ${periodDays}/${periodDays}).`
        : ` ${periodDays} ದಿನಗಳ ಕ್ರೆಡಿಟ್ ಅವಧಿಯಲ್ಲಿ ದಿನ ${input.daysElapsed}/${periodDays} (${input.daysRemaining} ದಿನ ಬಾಕಿ ಇದೆ).`
      : "";
    const upiPart = upiPaymentLink
      ? `\n\nಒನ್-ಟ್ಯಾಪ್ UPI ಪಾವತಿ ಲಿಂಕ್:\n${upiPaymentLink}\nUPI ID: ${effectiveUpiId}`
      : "";
    message =
      amount > 0
        ? `ನಮಸ್ಕಾರ ${retailerName} ಅವರೆ,\nನಮ್ಮ ಫ್ರೆಶ್ ಬೇಕ್ಸ್ (Namma Fresh Bakes) ಕಡೆಯಿಂದ ಸೌಹಾರ್ದಯುತ ನೆನಪು. ನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಬಾಕಿ ಇರುವ ಮೊತ್ತ ${formattedBalance}${contextPart}.${cyclePart}\nದಯವಿಟ್ಟು ಸಾಧ್ಯವಾದಷ್ಟು ಬೇಗ UPI ಅಥವಾ ನಗದು ಮೂಲಕ ಪಾವತಿ ಮಾಡಲು ವಿನಂತಿ.${upiPart}\nಧನ್ಯವಾದಗಳು,\nನಮ್ಮ ಫ್ರೆಶ್ ಬೇಕ್ಸ್, ಬೆಂಗಳೂರು`
        : `ನಮಸ್ಕಾರ ${retailerName} ಅವರೆ,\nನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಸದ್ಯ ಯಾವುದೇ ಬಾಕಿ ಇಲ್ಲ (${formattedBalance}). ನಿಮ್ಮ ನಿರಂತರ ಸಹಕಾರಕ್ಕೆ ಧನ್ಯವಾದಗಳು.\nನಮ್ಮ ಫ್ರೆಶ್ ಬೇಕ್ಸ್, ಬೆಂಗಳೂರು`;
  } else if (language === "hi") {
    const contextPart = context ? ` (${context})` : "";
    const cyclePart = hasCountdown
      ? input.daysRemaining! < 0
        ? ` आपकी ${periodDays} दिन की क्रेडिट अवधि ${Math.abs(
            input.daysRemaining!
          )} दिन अधिक हो चुकी है (दिन ${input.daysElapsed}/${periodDays}).`
        : input.daysRemaining === 0
        ? ` आपकी ${periodDays} दिन की क्रेडिट अवधि आज पूरी हो रही है (दिन ${periodDays}/${periodDays}).`
        : ` ${periodDays} दिन की क्रेडिट अवधि में दिन ${input.daysElapsed}/${periodDays} (${input.daysRemaining} दिन शेष).`
      : "";
    const upiPart = upiPaymentLink
      ? `\n\nवन-टैप UPI पेमेंट लिंक:\n${upiPaymentLink}\nUPI ID: ${effectiveUpiId}`
      : "";
    message =
      amount > 0
        ? `नमस्ते ${retailerName} जी,\nNamma Fresh Bakes की ओर से विनम्र स्मरण. आपके खाते में बकाया राशि ${formattedBalance}${contextPart} शेष है.${cyclePart}\nकृपया सुविधा अनुसार जल्द से जल्द UPI या नकद द्वारा भुगतान करने का कष्ट करें.${upiPart}\nधन्यवाद,\nNamma Fresh Bakes, बेंगलुरु`
        : `नमस्ते ${retailerName} जी,\nआपके खाते में अभी कोई बकाया शेष नहीं है (${formattedBalance}). आपके सहयोग के लिए धन्यवाद.\nNamma Fresh Bakes, बेंगलुरु`;
  } else {
    const contextPart = context ? ` (ref: ${context})` : "";
    const cyclePart = hasCountdown
      ? input.daysRemaining! < 0
        ? ` It is ${Math.abs(input.daysRemaining!)} day(s) past the ${periodDays}-day credit cycle (Day ${input.daysElapsed} of ${periodDays}).`
        : input.daysRemaining === 0
        ? ` Today is Day ${periodDays} of ${periodDays} (due today).`
        : ` Credit window: Day ${input.daysElapsed} of ${periodDays} — ${input.daysRemaining} days left.`
      : "";
    const upiPart = upiPaymentLink
      ? `\n\nOne-tap UPI Payment Link:\n${upiPaymentLink}\nUPI ID: ${effectiveUpiId}`
      : "";
    message =
      amount > 0
        ? `Namaskara ${retailerName},\nFriendly B2B Khata reminder from Namma Fresh Bakes, Bengaluru. Your pending balance is ${formattedBalance}${contextPart}.${cyclePart}\nKindly settle via UPI or Cash at your earliest convenience.${upiPart}\nThank you,\nNamma Fresh Bakes`
        : `Namaskara ${retailerName},\nYour Khata account with Namma Fresh Bakes currently has a zero balance (${formattedBalance}). Thank you for your timely business!\nNamma Fresh Bakes, Bengaluru`;
  }

  const normalizedPhoneDigits = normalizeWhatsAppDigits(input.phone);
  const encodedMessage = encodeURIComponent(message);
  const whatsappUrl =
    normalizedPhoneDigits.length >= 10
      ? `https://wa.me/${normalizedPhoneDigits}?text=${encodedMessage}`
      : `https://api.whatsapp.com/send?text=${encodedMessage}`;

  return {
    language,
    message,
    whatsappUrl,
    upiPaymentLink,
    normalizedPhoneDigits,
  };
}
