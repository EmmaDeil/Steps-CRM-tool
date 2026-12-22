export function isValidLoginEmail(email) {
  return /^\S+@\S+\.\S+$/.test(email.trim());
}

export function canSubmitLogin(email, password, minimumPasswordLength) {
  return isValidLoginEmail(email) &&
    Number.isInteger(minimumPasswordLength) &&
    minimumPasswordLength > 0 &&
    password.length >= minimumPasswordLength;
}
