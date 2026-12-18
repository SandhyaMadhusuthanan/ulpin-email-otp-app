# ULPIN SIH Prototype — Email OTP

This package keeps the existing ULPIN 3D Property Mapping frontend and replaces mobile-number SMS OTP login with real email OTP verification.

## Requirements
- Node.js 20 or newer
- A Gmail account used for project email delivery
- Google 2-Step Verification enabled on that account
- A Google App Password (16 characters)

## 1. Configure Gmail
1. Sign in to the project Gmail account.
2. Enable Google 2-Step Verification.
3. Open Google Account → Security → App passwords.
4. Create an app password (for example, name it `ULPIN SIH Prototype`).
5. Copy the generated 16-character password. Do not use your normal Gmail password.

Google may not offer App Passwords for some account types or security configurations. If the option is unavailable, use a transactional email provider that supports your sender/domain setup instead.

## 2. Install and configure
Open a terminal in this project folder and run:

```bash
npm install
```

Copy `.env.example` to `.env` and fill in:

```env
GMAIL_USER=your.project.email@gmail.com
GMAIL_APP_PASSWORD=your_16_character_google_app_password
PORT=3000
```

Keep `.env` private. Do not send it to teammates or commit it to GitHub.

## 3. Run locally

```bash
npm start
```

Open Chrome at `http://localhost:3000`.

Use one of the demo login credential pairs shown on the login screen, enter an email address you can access, request the OTP, and enter the six-digit code received by email.

## OTP behavior
- Six-digit OTP generated on the server using Node.js cryptographic randomness.
- OTP expires after five minutes.
- Resend cooldown: 30 seconds.
- Maximum five verification attempts per issued code.
- OTP is removed after successful verification or expiry.
- OTP is never sent to the browser in an API response.
- Rate limiting is applied to send and verify endpoints.

## 4. Deploy for teammates
Deploy this Node.js project as a Web Service on Render (or another Node.js host):
- Build command: `npm install`
- Start command: `npm start`
- Add `GMAIL_USER` and `GMAIL_APP_PASSWORD` as private environment variables in the hosting dashboard.
- Do not upload `.env` to GitHub.
- After deployment, share the generated HTTPS website URL with teammates. They can open it directly in Chrome.

For this SIH prototype, OTP records are kept in server memory. Use a persistent shared store and stronger session/authentication controls before any production use. Gmail sending limits and account policies apply; this setup is intended for low-volume demonstrations, not bulk email.
