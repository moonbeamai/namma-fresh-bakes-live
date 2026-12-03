export type NudgeLanguage = "kn" | "hi" | "en";

export interface BuildWhatsAppKhataNudgeInput {
  retailerName: string;
  balanceInr: number;
  recentItemsSummary?: string;
  language?: NudgeLanguage;
  phone?: string;
}

export interface WhatsAppKhataNudgeResult {
  language: NudgeLanguage;
  message: string;
  whatsappUrl: string;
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

  let message = "";

  if (language === "kn") {
    const contextPart = context ? ` (${context})` : "";
    message =
      amount > 0
        ? `ನಮಸ್ಕಾರ ${retailerName} ಅವರೆ,\nನಮ್ಮ ಫ್ರೆಶ್ ಬೇಕ್ಸ್ (Namma Fresh Bakes) ಕಡೆಯಿಂದ ಗೌರವಯುತ ನೆನಪು. ನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಬಾಕಿ ಇರುವ ಮೊತ್ತ ${formattedBalance}${contextPart}.\nದಯವಿಟ್ಟು ಸಾಧ್ಯವಾದಷ್ಟು ಬೇಗ UPI ಅಥವಾ ನಗದು ಮೂಲಕ ಪಾವತಿ ಮಾಡಲು ವಿನಂತಿ.\nಧನ್ಯವಾದಗಳು,\nನಮ್ಮ ಫ್ರೆಶ್ ಬೇಕ್ಸ್, ಬೆಂಗಳೂರು`
        : `ನಮಸ್ಕಾರ ${retailerName} ಅವರೆ,\nನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಸದ್ಯ ಯಾವುದೇ ಬಾಕಿ ಇಲ್ಲ (${formattedBalance}). ನಿಮ್ಮ ನಿರಂತರ ಸಹಕಾರಕ್ಕೆ ಧನ್ಯವಾದಗಳು.\nನಮ್ಮ ಫ್ರೆಶ್ ಬೇಕ್ಸ್, ಬೆಂಗಳೂರು`;
  } else if (language === "hi") {
    const contextPart = context ? ` (${context})` : "";
    message =
      amount > 0
        ? `नमस्ते ${retailerName} जी,\nNamma Fresh Bakes की ओर से विनम्र स्मरण. आपके खाते में बकाया राशि ${formattedBalance}${contextPart} शेष है.\nकृपया सुविधा अनुसार जल्द से जल्द UPI या नकद द्वारा भुगतान करने का कष्ट करें.\nधन्यवाद,\nNamma Fresh Bakes, बेंगलुरु`
        : `नमस्ते ${retailerName} जी,\nआपके खाते में अभी कोई बकाया शेष नहीं है (${formattedBalance}). आपके सहयोग के लिए धन्यवाद.\nNamma Fresh Bakes, बेंगलुरु`;
  } else {
    const contextPart = context ? ` (ref: ${context})` : "";
    message =
      amount > 0
        ? `Namaskara ${retailerName},\nGentle B2B Khata reminder from Namma Fresh Bakes, Bengaluru. Your pending balance is ${formattedBalance}${contextPart}.\nKindly settle via UPI or Cash at your earliest convenience.\nThank you,\nNamma Fresh Bakes`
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
    normalizedPhoneDigits,
  };
}
