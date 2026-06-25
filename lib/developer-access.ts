type RoleBearingUser = {
  email?: string | null;
  role?: string | null;
};

function developerEmails() {
  return [
    process.env.DEV_ACCOUNT_EMAILS,
    process.env.DEVELOPER_EMAILS,
    process.env.DEV_EMAILS,
  ]
    .filter(Boolean)
    .flatMap((value) => String(value).split(","))
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isDeveloperEmail(email: string | null | undefined) {
  if (!email) return false;
  return developerEmails().includes(email.trim().toLowerCase());
}

export function effectiveUserRole(user: RoleBearingUser | null | undefined) {
  if (!user) return null;
  if (isDeveloperEmail(user.email)) return "dev";
  return user.role || "user";
}

export function withEffectiveUserRole<T extends RoleBearingUser>(user: T): T {
  return { ...user, role: effectiveUserRole(user) };
}

export function isDeveloperUser(user: RoleBearingUser | null | undefined) {
  const role = effectiveUserRole(user);
  return role === "dev" || role === "admin";
}
