import { Member, MemberId } from "../planning/types";

export interface RequestHeaders {
  [name: string]: string | undefined;
}

export interface IdentityConfig {
  /** Maps a lower-cased Entra ID sign-in name to a household member id. */
  memberByEmail: Record<string, MemberId>;
  /** Local development only: trust the x-dev-member header. */
  allowDevHeader: boolean;
}

export function parseMemberEmails(value: string | undefined): Record<string, MemberId> {
  const mapping: Record<string, MemberId> = {};
  for (const pair of (value ?? "").split(",")) {
    const [memberId, email] = pair.split("=").map((part) => part.trim());
    if (memberId && email) mapping[email.toLowerCase()] = memberId;
  }
  return mapping;
}

/** Resolves the signed-in household member from the Static Web Apps client principal header. */
export function resolveMember(headers: RequestHeaders, members: Member[], config: IdentityConfig): Member | null {
  let memberId: MemberId | undefined;
  const principalHeader = headers["x-ms-client-principal"];
  if (principalHeader) {
    try {
      const principal = JSON.parse(Buffer.from(principalHeader, "base64").toString("utf8")) as { userDetails?: string };
      memberId = config.memberByEmail[(principal.userDetails ?? "").toLowerCase()];
    } catch {
      return null;
    }
  } else if (config.allowDevHeader) {
    memberId = headers["x-dev-member"];
  }
  return members.find((member) => member.id === memberId) ?? null;
}
