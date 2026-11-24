import "server-only";

import { decryptSecret, encryptSecret } from "@/lib/crypto/secret";
import { createAdminClient } from "@/lib/supabase/admin";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const SKEW_MS = 60_000;

function googleOAuthClient(): { id: string; secret: string } {
  const id = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  if (!id || !secret) {
    throw new Error(
      "GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET must match the Google provider in Supabase.",
    );
  }
  return { id, secret };
}

/** Persist tokens from a Supabase OAuth session. Refresh token may be absent on re-consent. */
export async function saveGoogleTokensFromSession(args: {
  userId: string;
  accessToken: string | null | undefined;
  refreshToken: string | null | undefined;
  /** Seconds until access expiry, when Google/Supabase provides it. */
  expiresIn?: number | null;
}): Promise<void> {
  if (!args.refreshToken && !args.accessToken) return;

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("google_tokens")
    .select("refresh_token_enc, calendar_id")
    .eq("user_id", args.userId)
    .maybeSingle();

  const refreshEnc = args.refreshToken
    ? encryptSecret(args.refreshToken)
    : existing?.refresh_token_enc;

  if (!refreshEnc) {
    // First sign-in without a refresh token — nothing useful to store yet.
    return;
  }

  const expiresAt =
    args.accessToken && args.expiresIn
      ? new Date(Date.now() + args.expiresIn * 1000).toISOString()
      : args.accessToken
        ? new Date(Date.now() + 55 * 60 * 1000).toISOString()
        : null;

  const row = {
    user_id: args.userId,
    refresh_token_enc: refreshEnc,
    access_token_enc: args.accessToken
      ? encryptSecret(args.accessToken)
      : null,
    access_expires_at: expiresAt,
    calendar_id: existing?.calendar_id ?? null,
  };

  const { error } = await admin.from("google_tokens").upsert(row);
  if (error) {
    console.error("google_tokens upsert failed", error.message);
  }
}

/** A usable access token, refreshing against Google when needed. */
export async function getGoogleAccessToken(userId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("google_tokens")
    .select("refresh_token_enc, access_token_enc, access_expires_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) return null;

  const stillGood =
    data.access_token_enc &&
    data.access_expires_at &&
    new Date(data.access_expires_at).getTime() > Date.now() + SKEW_MS;

  if (stillGood && data.access_token_enc) {
    return decryptSecret(data.access_token_enc);
  }

  const refresh = decryptSecret(data.refresh_token_enc);
  const client = googleOAuthClient();
  const body = new URLSearchParams({
    client_id: client.id,
    client_secret: client.secret,
    refresh_token: refresh,
    grant_type: "refresh_token",
  });

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!response.ok) {
    console.error("Google token refresh failed", await response.text());
    return null;
  }

  const json = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!json.access_token) return null;

  const expiresAt = new Date(
    Date.now() + (json.expires_in ?? 3500) * 1000,
  ).toISOString();

  await admin
    .from("google_tokens")
    .update({
      access_token_enc: encryptSecret(json.access_token),
      access_expires_at: expiresAt,
    })
    .eq("user_id", userId);

  return json.access_token;
}

export async function getStoredCalendarId(userId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("google_tokens")
    .select("calendar_id")
    .eq("user_id", userId)
    .maybeSingle();
  return data?.calendar_id ?? null;
}

export async function setStoredCalendarId(
  userId: string,
  calendarId: string,
): Promise<void> {
  const admin = createAdminClient();
  await admin
    .from("google_tokens")
    .update({ calendar_id: calendarId })
    .eq("user_id", userId);
}

export async function hasGoogleRefreshToken(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("google_tokens")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}
