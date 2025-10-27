const { google } = require('googleapis');
const { Groq } = require('groq-sdk');
const fs = require('fs');

// Groq setup
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// OAuth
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
    throw new Error('Run auth flow first: Visit ' + auth.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: ['https://www.googleapis.com/auth/gmail.readonly']
    }));
  }
}

// Exchange code
async function exchangeCodeForToken(code) {
  const OAuth2 = google.auth.OAuth2;
  const PORT = process.env.PORT || 3001;
  const auth = new OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    `http://localhost:${PORT}/callback`
  );

  const { tokens } = await auth.getToken(code);
  auth.setCredentials(tokens);
  
  const tokenPath = './tokens.json';
  fs.writeFileSync(tokenPath, JSON.stringify(tokens));
  
  return tokens;
}

// Revoke/delete token
function revokeToken() {
  const tokenPath = './tokens.json';
  if (fs.existsSync(tokenPath)) {
    fs.unlinkSync(tokenPath);
    return true;
  }
  return false;
}

// Summarize single email
async function summarizeEmail(auth, msgId) {
  const gmail = google.gmail({ version: 'v1', auth });
  const msg = await gmail.users.messages.get({ userId: 'me', id: msgId });
  
  const headers = msg.data.payload.headers;
  const subject = headers.find(h => h.name === 'Subject')?.value || 'No Subject';
  const from = headers.find(h => h.name === 'From')?.value || 'Unknown';
  
  let body = '';
  const payload = msg.data.payload;
  if (payload.parts) {
    const textPart = payload.parts.find(p => p.mimeType === 'text/plain');
    if (textPart && textPart.body.data) {
      body = Buffer.from(textPart.body.data, 'base64').toString('utf-8');
    }
  } else if (payload.body.data) {
    body = Buffer.from(payload.body.data, 'base64').toString('utf-8');
  }
  body = body.substring(0, 1000);

  const prompt = `You are an expert at summarizing emails for a small IoT display.

Given the email subject, sender, and body text, generate ONE very short summary (max 50 characters) that tells the recipient exactly what the email is about.

Requirements:
- Write a very short, concise summary (max 50 characters)
- Include only the most important information
- Add urgency level at the end: [High], [Medium], or [Low]
- No greetings, emojis, filler, or quotes
- Use abbreviations when possible
- Output ONLY the one summary, no explanations

Example outputs:
SE interview 2025/11/1 at 2pm [High]
Payment overdue invoice DT2025-118 [High]
Meeting today 2PM confirm [Medium]
Add Thanksgiving shots portfolio [Low]
Login fixed test confirm [Medium]

Now summarize this email:

Subject: ${subject}
From: ${from}
Body:
${body}`;

  const completion = await groq.chat.completions.create({
    messages: [{ role: 'user', content: prompt }],
    model: 'llama-3.1-8b-instant',
    temperature: 0.1
  });

  try {
    const summary = completion.choices[0].message.content.trim();
    
    // Extract urgency from summary
    let urgency = 'Low';
    if (summary.includes('[High]')) urgency = 'High';
    else if (summary.includes('[Medium]')) urgency = 'Medium';
    
    // Clean summary (remove urgency brackets)
    const cleanSummary = summary.replace(/\[(High|Medium|Low)\]/g, '').trim();
    
    return {
      subject: subject,
      from: from,
      summary: cleanSummary,
      urgency: urgency,
      timestamp: new Date().toISOString()
    };
  } catch {
    throw new Error('LLM response failed');
  }
}

// Get last unread summary
async function getLastUnreadSummary() {
  const auth = getGmailAuth();
  const gmail = google.gmail({ version: 'v1', auth });

  const res = await gmail.users.messages.list({
    userId: 'me',
    q: 'is:unread',
    maxResults: 1,
    orderBy: 'internalDate desc'
  });

  const messages = res.data.messages || [];
  if (messages.length === 0) {
    return { summary: null, error: 'No unread emails' };
  }

  const msg = messages[0];
  try {
    const summary = await summarizeEmail(auth, msg.id);
    return { summary, error: null };
  } catch (err) {
    return { summary: null, error: err.message };
  }
}

module.exports = { 
  getLastUnreadSummary, 
  getGmailAuth,
  exchangeCodeForToken,
  revokeToken 
};