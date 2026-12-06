type PasswordCheck = "empty" | "mismatch" | "pending" | "ok";

export function checkPasswords(password: string, confirmation: string): PasswordCheck {
  if (password.length === 0) return "empty";
  if (confirmation.length === 0) return "pending";
  return password.normalize("NFC") === confirmation.normalize("NFC") ? "ok" : "mismatch";
}
