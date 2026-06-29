type RoleBearingUser = {
  email?: string | null;
  role?: string | null;
};

export function developerEmail() {
  return [
    process.env.DEV_ACCOUNT_EMAILS,
    process.env.DEVELOPER_EMAILS,
    process.env.DEV_EMAILS,
  ]
    .filter(Boolean)
    .flatMap((value) => String(value).split(","))
    .map((email) => email.trim().toLowerCase())
    .find(Boolean) || "";
}

export function isDeveloperEmail(email: string | null | undefined) {
  if (!email) return false;
  return email.trim().toLowerCase() === developerEmail();
}

export function effectiveUserRole(user: RoleBearingUser | null | undefined) {
  if (!user) return null;
  if (isDeveloperEmail(user.email)) return "dev";
  if (user.role === "dev") return "user";
  return user.role || "user";
}

export function withEffectiveUserRole<T extends RoleBearingUser>(user: T): T {
  return { ...user, role: effectiveUserRole(user) };
}

export function isDeveloperUser(user: RoleBearingUser | null | undefined) {
  return effectiveUserRole(user) === "dev";
}
