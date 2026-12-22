import { randomInt } from "node:crypto";

export const PASSWORD_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const PASSWORD_GROUPS = 5;
export const PASSWORD_GROUP_LENGTH = 4;

export const passwordEntropyBits = () => PASSWORD_GROUPS * PASSWORD_GROUP_LENGTH * Math.log2(PASSWORD_ALPHABET.length);

const draw = (length: number) =>
  Array.from({ length }, () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)]).join("");

export function temporaryPassword(): string {
  for (;;) {
    const body = draw(PASSWORD_GROUPS * PASSWORD_GROUP_LENGTH);
    if (!/[a-z]/.test(body) || !/[0-9]/.test(body)) continue;
    return body.match(new RegExp(`.{${PASSWORD_GROUP_LENGTH}}`, "g"))!.join("-");
  }
}
