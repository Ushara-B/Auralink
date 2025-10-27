const { google } = require('googleapis');
const fs = require('fs');

// Import auth from emails.js (copy-paste or require if modular)
function getGmailAuth() {
  const OAuth2 = google.auth.OAuth2;
  const PORT = process.env.PORT || 3001;
  const auth = new OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    `http://localhost:${PORT}/callback`
  );
  
  const tokenPath = './tokens.json';
  if (fs.existsSync(tokenPath)) {
    const tokens = JSON.parse(fs.readFileSync(tokenPath, 'utf8'));
    auth.setCredentials(tokens);
    return auth;
  } else {
    throw new Error('No tokens.json—run auth first via /api/emails/summarize');
  }
}

async function testGmailRead() {
  try {
    console.log('Testing Gmail read access...');
    const auth = getGmailAuth();
    const gmail = google.gmail({ version: 'v1', auth });

    // Fetch last 1 message (recent, all inbox—change q:'is:unread' for unreads only)
    const res = await gmail.users.messages.list({
      userId: 'me',
      q: 'in:inbox',  // Inbox; or 'is:unread' for unreads
      maxResults: 1,
      orderBy: 'internalDate desc'  // Newest first
    });

    const messages = res.data.messages;
    if (!messages || messages.length === 0) {
      console.log('❌ No emails found. Send a test email or check query.');
      return;
    }

    const msg = messages[0];
    const msgDetails = await gmail.users.messages.get({ userId: 'me', id: msg.id });

    const headers = msgDetails.data.payload.headers;
    const subject = headers.find(h => h.name === 'Subject')?.value || 'No Subject';
    const from = headers.find(h => h.name === 'From')?.value || 'Unknown';

    let body = '';
    const payload = msgDetails.data.payload;
    if (payload.parts) {
      const textPart = payload.parts.find(p => p.mimeType === 'text/plain');
      if (textPart && textPart.body.data) {
        body = Buffer.from(textPart.body.data, 'base64').toString('utf-8');
      }
    } else if (payload.body.data) {
      body = Buffer.from(payload.body.data, 'base64').toString('utf-8');
    }
    body = body.substring(0, 200) + '...';  // Snippet

    console.log('✅ Success! Last email:');
    console.log(`Subject: ${subject}`);
    console.log(`From: ${from}`);
    console.log(`Body snippet: ${body}`);
    console.log('Full message ID:', msg.id);

  } catch (err) {
    console.error('❌ Gmail read failed:', err.message);
    if (err.code === 401) console.log('Tip: Token expired—re-auth via /api/emails/summarize.');
    if (err.message.includes('decode')) console.log('Tip: Email has attachments—ignore for test.');
  }
}

testGmailRead().then(() => {
  console.log('Test complete.');
  process.exit(0);
});