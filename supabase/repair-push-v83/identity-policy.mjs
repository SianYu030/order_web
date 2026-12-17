// V83: authorization policy, to be called only with a server-verified session.
export function repairPushPrincipal(session, now = Date.now()) {
  const roles = {"3109":["admin","repair_manager"],"A1702":["repair"],"A2758":["repair"]};
  if (!session || typeof session.account !== "string" || !Object.hasOwn(roles,session.account) ||
      !roles[session.account].includes(session.role) ||
      !Number.isFinite(session.expiresAt) || session.expiresAt <= now) return null;
  return {employeeId:session.account, canManage:session.account==="3109"};
}
// Never call this with browser-supplied identity or unverified token claims.
