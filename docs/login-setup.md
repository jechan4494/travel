# Password mail and Kakao sign-in: what has to be switched on

The app needs no change for any of this. Keys and passwords go into the Supabase dashboard only, never into this repository or the app.

## Password mail
Supabase's own mail reaches only the members of the Supabase project (and 2 mails an hour). For everybody else: Supabase → Authentication → Emails → SMTP Settings → enable custom SMTP.

With a Gmail account: host `smtp.gmail.com`, port `465`, user name and sender = the address, password = an app password of that Google account (needs 2-step verification).

The link opens `<site>/reset`. The address must match Authentication → URL Configuration → Redirect URLs. A link that lands on the front page is sent on to `/reset`.

## Kakao
1. developers.kakao.com → create an app. Turn it into a Biz App: Supabase always asks for `account_email`, which only those may use.
2. Kakao Login: ON. Consent items: `profile_nickname`, `profile_image`, `account_email`.
3. Platform key → REST API key: redirect URI `https://<project>.supabase.co/auth/v1/callback`; activate the client secret.
4. Supabase → Authentication → Providers → Kakao: REST API key as client ID, client secret, enable.
5. Supabase → Authentication settings → allow manual linking, for "카카오 연결하기" in the settings screen.
6. For the phone app add `tripquest://**` (and `tripquest-dev://**`) to the redirect URLs.

Kakao is the only way to make an account in the app. The e-mail form stays for accounts made before; it is behind a small link, and opens by itself when `/auth/v1/settings` says Kakao is off. An account with the same verified e-mail is joined by Supabase; otherwise Kakao makes a new account, so someone who comes in by e-mail is asked to link Kakao.

A wrong redirect URI shows as KOE006 only after logging in to Kakao; a check while logged out cannot prove it right.
