# Sign-in email

`sign-in-code.html` puts the 6-digit code in the email, with the link as a backup. The owner pastes it into the hosted project once, after custom SMTP is set (Supabase locks templates until then):

1. Authentication > Emails > SMTP Settings: turn on custom SMTP (any provider, for example Resend or Postmark, with a sender on a domain you own).
2. Authentication > Emails > Templates > **Confirm signup**: subject `Your sign-in code: {{ .Token }}`, body = the HTML file.
3. Same for **Magic link**.
4. Authentication > Sign In / Providers > Email: Email OTP length stays 6 (it must match `codeLength` in the apps).

New users get "Confirm signup" and returning users get "Magic link", so both need the code.
