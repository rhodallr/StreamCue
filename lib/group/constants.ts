export const MAX_MEMBERS = 8;
export const MIN_MEMBERS = 2;
export const MAX_NAME_LENGTH = 24;

/** No vowels or lookalikes, so codes never spell anything and are easy to read out. */
const CODE_ALPHABET = "23456789bcdfghjkmnpqrstvwxz";
const CODE_LENGTH = 8;
export const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

export function createCode(): string {
  let code = "";
  while (code.length < CODE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(CODE_LENGTH))) {
      // Skipping the top values keeps every character equally likely.
      const limit = 256 - (256 % CODE_ALPHABET.length);
      if (byte < limit && code.length < CODE_LENGTH) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
    }
  }
  return code;
}
