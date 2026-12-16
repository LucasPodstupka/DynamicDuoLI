// The open house team. Emails are the team members' work addresses (fine to commit; passwords
// are NOT here, they live in Vercel env vars). Used by the /openhouse team sign-in, the
// "Who else is running it with you?" co-host checkboxes, and the follow-up email sender.

export const TEAM = [
  { id: "lucas", first: "Lucas", name: "Lucas Podstupka", email: "lucas@therealtyadvisors.com", pwEnv: "OPEN_HOUSE_PW_LUCAS", gmailPwEnv: "OPEN_HOUSE_GMAIL_PW_LUCAS" },
  { id: "nick", first: "Nick", name: "Nick Barberio", email: "nickbarberio@therealtyadvisors.com", pwEnv: "OPEN_HOUSE_PW_NICK", gmailPwEnv: "OPEN_HOUSE_GMAIL_PW_NICK" },
  { id: "jeff", first: "Jeff", name: "Jeff Memisha", email: "jeff@therealtyadvisors.com", pwEnv: "OPEN_HOUSE_PW_JEFF", gmailPwEnv: "OPEN_HOUSE_GMAIL_PW_JEFF" },
  { id: "angela", first: "Angela", name: "Angela Barberio", email: "angela@therealtyadvisors.com", pwEnv: "OPEN_HOUSE_PW_ANGELA", gmailPwEnv: "OPEN_HOUSE_GMAIL_PW_ANGELA" },
];

export const TEAM_PUBLIC = TEAM.map(({ id, first, name, email }) => ({ id, first, name, email }));
export const memberById = (id) => TEAM.find((m) => m.id === id) || null;
export const memberByEmail = (email) => {
  const e = String(email || "").trim().toLowerCase();
  return TEAM.find((m) => m.email === e) || null;
};
// Keep only known team ids, no duplicates, and never the host.
export function cleanCohosts(ids, hostId) {
  const list = Array.isArray(ids) ? ids : [];
  return TEAM.map((m) => m.id).filter((id) => id !== hostId && list.includes(id));
}
// Follow-ups go out from the host's own @therealtyadvisors.com mailbox (Gmail).
export const fromHeader = (m) => m.name + " <" + m.email + ">";
