const nodemailer = require('nodemailer');
const cron = require('node-cron');
const db = require('../db');
const path = require('path');
const fs = require('fs');
const { Resend } = require('resend');

async function getEmailConfig() {
  let settingsObj = {};
  try {
    const settingsArray = await db.all('SELECT * FROM settings');
    for (const row of settingsArray) {
      settingsObj[row.key] = row.value;
    }
  } catch (err) {
    console.error('[EmailConfig] Error reading settings table:', err.message);
  }

  const apiKey = (settingsObj.resend_api_key || settingsObj.brevo_api_key || process.env.BREVO_API_KEY || process.env.RESEND_API_KEY || '').trim();
  const fromEmail = (settingsObj.from_email || process.env.FROM_EMAIL || 'zenitudecelebrations@gmail.com').trim();
  const fromName = (settingsObj.from_name || process.env.FROM_NAME || 'Zenitude Celebrations').trim();

  let provider = 'smtp';
  if (apiKey.startsWith('xkeysib-') || process.env.BREVO_API_KEY || settingsObj.brevo_api_key) {
    provider = 'brevo';
  } else if (apiKey.startsWith('re_') || process.env.RESEND_API_KEY || settingsObj.resend_api_key) {
    provider = 'resend';
  }

  return {
    provider: provider,
    apiKey: apiKey,
    resendApiKey: apiKey.startsWith('re_') ? apiKey : '',
    brevoApiKey: apiKey.startsWith('xkeysib-') ? apiKey : (settingsObj.brevo_api_key || process.env.BREVO_API_KEY || ''),
    fromEmail: fromEmail,
    fromName: fromName,
    fromFormatted: `${fromName} <${fromEmail}>`,
    host: (settingsObj.smtp_host || process.env.SMTP_HOST || '').trim(),
    port: parseInt(settingsObj.smtp_port || process.env.SMTP_PORT || '465', 10),
    user: (settingsObj.smtp_user || process.env.SMTP_USER || '').trim(),
    pass: (settingsObj.smtp_pass || process.env.SMTP_PASS || '').trim(),
    masterReminder: settingsObj.master_reminder !== 'false' && settingsObj.reminders_enabled !== 'false'
  };
}

async function createTransport() {
  const config = await getEmailConfig();
  if (!config.host || !config.user || !config.pass) {
    return null;
  }
  
  const isSecure = Number(config.port) === 465;
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: isSecure,
    auth: {
      user: config.user,
      pass: config.pass
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    tls: {
      rejectUnauthorized: false
    }
  });
}

const MONTH_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12
};

function normalizeDateStr(dateStr) {
  if (!dateStr) return '01-01';
  let str = String(dateStr).trim().toLowerCase();
  if (!str) return '01-01';

  // 1. Check for month names (e.g., '24 Sep 1995', 'September 24 1998', '24th September')
  for (const [mName, mNum] of Object.entries(MONTH_MAP)) {
    const reg = new RegExp('(^|[^a-z])' + mName + '([^a-z]|$)', 'i');
    if (reg.test(str)) {
      const cleaned = str.replace(/(?:st|nd|rd|th)/gi, ' ');
      const nums = cleaned.match(/\d+/g);
      if (nums && nums.length > 0) {
        let day = parseInt(nums[0], 10);
        let year = null;
        if (day > 31) {
          year = day;
          if (nums.length > 1) day = parseInt(nums[1], 10);
        } else if (nums.length > 1) {
          const second = parseInt(nums[1], 10);
          if (second > 31) year = second;
        }
        if (day >= 1 && day <= 31) {
          const mm = String(mNum).padStart(2, '0');
          const dd = String(day).padStart(2, '0');
          return year ? `${year}-${mm}-${dd}` : `${mm}-${dd}`;
        }
      }
    }
  }

  // 2. Handle ISO date strings (e.g., '1995-09-24T00:00:00.000Z')
  if (str.includes('t')) {
    str = str.split('t')[0];
  }

  // 3. 4-digit compact strings like '0924'
  if (/^\d{4}$/.test(str)) {
    const p1 = parseInt(str.substring(0, 2), 10);
    const p2 = parseInt(str.substring(2, 4), 10);
    if (p1 >= 1 && p1 <= 12 && p2 >= 1 && p2 <= 31) {
      return String(p1).padStart(2, '0') + '-' + String(p2).padStart(2, '0');
    }
  }

  // 4. Split on any separator: '-', '/', '.', or whitespace
  const parts = str.split(/[-/.\s]+/).filter(Boolean).map(p => parseInt(p, 10)).filter(n => !isNaN(n));
  if (parts.length === 0) return '01-01';

  if (parts.length >= 3) {
    let [p1, p2, p3] = parts;
    let year = null, month, day;

    if (p1 > 31) {
      // YYYY-MM-DD or YYYY-DD-MM
      year = p1;
      if (p2 <= 12 && p3 <= 31) {
        month = p2; day = p3;
      } else if (p3 <= 12 && p2 <= 31) {
        month = p3; day = p2;
      } else {
        month = p2; day = p3;
      }
    } else if (p3 > 31) {
      // DD-MM-YYYY or MM-DD-YYYY
      year = p3;
      if (p1 > 12 && p2 <= 12) {
        day = p1; month = p2;
      } else if (p2 > 12 && p1 <= 12) {
        month = p1; day = p2;
      } else {
        day = p1; month = p2;
      }
    } else {
      month = p1; day = p2;
    }

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const mm = String(month).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      return year ? `${year}-${mm}-${dd}` : `${mm}-${dd}`;
    }
  } else if (parts.length === 2) {
    let [p1, p2] = parts;
    let month, day;
    if (p1 > 12 && p2 <= 12) {
      day = p1; month = p2;
    } else if (p2 > 12 && p1 <= 12) {
      month = p1; day = p2;
    } else {
      month = p1; day = p2;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
    }
  }

  return '01-01';
}

function formatDateLong(dateStr) {
  if (!dateStr) return '';
  const norm = normalizeDateStr(dateStr);
  const parts = norm.split('-');
  let y = null, m, d;
  if (parts.length === 3) {
    y = parts[0];
    m = parts[1];
    d = parts[2];
  } else {
    m = parts[0];
    d = parts[1];
  }
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const monthName = months[parseInt(m, 10) - 1] || m;
  return y ? `${monthName} ${parseInt(d, 10)}, ${y}` : `${monthName} ${parseInt(d, 10)}`;
}

function getInitials(name) {
  if (!name) return '🎂';
  const parts = name.trim().split(' ').filter(n => n.length > 0);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function generateGoogleCalendarUrl(name, dateStr) {
  const now = new Date();
  const norm = normalizeDateStr(dateStr);
  const parts = norm.split('-').map(Number);
  let m, d;
  if (parts.length === 3) {
    m = parts[1];
    d = parts[2];
  } else {
    m = parts[0];
    d = parts[1];
  }
  let targetYear = now.getFullYear();
  const dateObj = new Date(targetYear, m - 1, d);
  if (dateObj < now) {
    targetYear++;
  }
  const y = targetYear.toString();
  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  const formatted = `${y}${mm}${dd}`;

  const title = encodeURIComponent(`🎂 Birthday: ${name}`);
  const details = encodeURIComponent(`Don't forget to celebrate and wish ${name} a very Happy Birthday! 🎉`);

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${formatted}/${formatted}&details=${details}`;
}

async function getAppBaseUrl() {
  try {
    const row = await db.get("SELECT value FROM settings WHERE key = 'app_url'");
    if (row && row.value) return row.value.replace(/\/+$/, '');
  } catch (e) {}
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, '');
  if (process.env.RENDER_EXTERNAL_URL) return process.env.RENDER_EXTERNAL_URL.replace(/\/+$/, '');
  return 'https://birthdaylist-one.vercel.app';
}

// ============================================================================
// TEMPLATE 1: Executive Professional VIP Birthday Wish (For Celebrant)
// ============================================================================
async function generateBirthdayPersonWishEmailHtml(birthday, customMessage = null) {
  const formattedDate = formatDateLong(birthday.date);
  const celebrantName = birthday.name || 'Valued Colleague';
  const baseUrl = await getAppBaseUrl();
  const chatUrl = `${baseUrl}/chat`;
  const memoriesUrl = `${baseUrl}/memories`;
  const homeUrl = `${baseUrl}/`;
  const wishBody = customMessage || `On behalf of the entire Zenitude Circle, we wish you a joyous and fulfilling birthday! May this upcoming milestone year bring you robust health, inspiring breakthroughs, enduring happiness, and the continued warmth of friends, family, and colleagues.`;
  const notesText = birthday.notes ? birthday.notes.trim() : '';

  let photoSrc = null;
  if (birthday.photo) {
    if (birthday.photo.startsWith('http://') || birthday.photo.startsWith('https://')) {
      photoSrc = birthday.photo;
    } else if (birthday.photo.startsWith('data:')) {
      photoSrc = birthday.id ? `${baseUrl}/api/birthdays/${birthday.id}/photo` : birthday.photo;
    } else {
      const cleanPhoto = birthday.photo.replace(/^\/+/, '').replace(/^uploads\//, '');
      photoSrc = `${baseUrl}/uploads/${cleanPhoto}`;
    }
  }

  return `<!DOCTYPE html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no, address=no, email=no, date=no, url=no">
  <title>Happy Birthday, ${celebrantName} — Zenitude Workspace</title>
  <!--[if mso]>
  <xml>
    <o:OfficeDocumentSettings>
      <o:PixelsPerInch>96</o:PixelsPerInch>
    </o:OfficeDocumentSettings>
  </xml>
  <![endif]-->
  <style>
    /* Global Reset */
    body, table, td, p, a, li, blockquote { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; }
    table { border-collapse: collapse !important; }
    body { height: 100% !important; margin: 0 !important; padding: 0 !important; width: 100% !important; background-color: #F8FAFC; }

    /* Mobile Responsive Optimizations */
    @media only screen and (max-width: 620px) {
      .email-outer-td { padding: 12px 6px !important; }
      .email-main-table { width: 100% !important; max-width: 100% !important; border-radius: 16px !important; }
      .header-cell { padding: 20px 18px 16px 18px !important; }
      .content-cell { padding: 24px 18px 20px 18px !important; }
      .spotlight-padding-td { padding: 18px 14px !important; }
      .footer-cell { padding: 20px 18px !important; }
      .brand-title { font-size: 20px !important; }
      .badge-tag { font-size: 9.5px !important; padding: 3px 7px !important; }
      .header-date-text { font-size: 11.5px !important; }
      .salutation-title { font-size: 22px !important; }
      .spotlight-avatar-td { width: 64px !important; padding-right: 14px !important; }
      .spotlight-avatar-box { width: 60px !important; height: 60px !important; line-height: 60px !important; font-size: 21px !important; }
      .celebrant-name-text { font-size: 18px !important; }
      .btn-container-table { width: 100% !important; margin: 22px 0 12px 0 !important; }
      .btn-cell-stack { display: block !important; width: 100% !important; padding-right: 0 !important; padding-bottom: 10px !important; }
      .action-button { display: block !important; width: 100% !important; text-align: center !important; box-sizing: border-box !important; padding: 14px 18px !important; font-size: 14px !important; }
      .quote-callout { padding: 16px 16px !important; margin: 16px 0 !important; font-size: 14px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #1E293B; -webkit-font-smoothing: antialiased; line-height: 1.6;">

  <!-- Invisible Preheader for Inbox Preview -->
  <div style="display: none; font-size: 1px; color: #F8FAFC; line-height: 1px; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden;">
    ✨ Happy Birthday, ${celebrantName}! The entire Zenitude Circle celebrates your special day today (${formattedDate}). Read our heartfelt greetings...
  </div>

  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC;">
    <tr>
      <td align="center" class="email-outer-td" style="padding: 36px 14px;">
        
        <!-- Main Email Container (Executive Card Style) -->
        <table border="0" cellpadding="0" cellspacing="0" width="100%" class="email-main-table" style="max-width: 600px; background-color: #FFFFFF; border-radius: 20px; overflow: hidden; box-shadow: 0 12px 36px rgba(15, 23, 42, 0.08); border: 1px solid #E2E8F0;">
          
          <!-- Top Multi-Tone Sunset Rainbow Accent Line -->
          <tr>
            <td height="6" style="background: linear-gradient(90deg, #FF6B6B 0%, #FF8E53 35%, #FFA41B 70%, #F43F5E 100%);"></td>
          </tr>

          <!-- High-Res Festive Hero Celebration Banner Artwork -->
          <tr>
            <td align="center" style="padding: 0; background-color: #FFF5F5; line-height: 0;">
              <img src="${baseUrl}/images/email-celebration-banner.svg" alt="Happy Birthday Celebration!" width="600" style="display: block; width: 100%; max-width: 600px; height: auto; border: 0;" />
            </td>
          </tr>

          <!-- Letterhead Header -->
          <tr>
            <td class="header-cell" style="padding: 24px 38px 20px 38px; border-bottom: 1px solid #F1F5F9; background: linear-gradient(180deg, #FFFFFF 0%, #FAF5FF 100%);">
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td valign="middle">
                    <span class="brand-title" style="font-family: Georgia, 'Playfair Display', serif; font-size: 22px; font-weight: 800; color: #0F172A; letter-spacing: -0.2px;">Zenitude</span>
                    <span class="badge-tag" style="display: inline-block; margin-left: 8px; background: #FFE4E6; color: #E11D48; font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 6px; letter-spacing: 0.8px; text-transform: uppercase; border: 1px solid rgba(225,29,72,0.15);">👑 VIP CELEBRATION</span>
                  </td>
                  <td align="right" valign="middle" class="header-date-text" style="font-size: 13px; color: #64748B; font-weight: 600;">
                    🗓️ ${formattedDate}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Letter Content -->
          <tr>
            <td class="content-cell" style="padding: 30px 38px 26px 38px;">
              
              <!-- Salutation -->
              <h1 class="salutation-title" style="font-size: 24px; font-weight: 800; color: #0F172A; margin: 0 0 14px 0; letter-spacing: -0.4px;">
                Happy Birthday, ${celebrantName}! 🎉🎂
              </h1>

              <p style="font-size: 15.5px; color: #334155; margin: 0 0 20px 0; line-height: 1.75;">
                Today marks an extraordinary milestone. On behalf of everyone across the Zenitude Circle, we pause to honor and celebrate <strong>you</strong> — your energy, leadership, and the positive inspiration you bring to our team every single day.
              </p>

              <!-- Celebrant Spotlight Card Component with Generous Nested Padding -->
              <table border="0" cellpadding="0" cellspacing="0" width="100%" class="spotlight-card-wrapper" style="background: linear-gradient(135deg, #FFF7ED 0%, #FAF5FF 100%); border-radius: 16px; border: 1.5px solid #FED7AA; margin: 24px 0; box-shadow: 0 4px 14px rgba(254,215,170,0.25);">
                <tr>
                  <td class="spotlight-padding-td" style="padding: 24px 26px;">
                    <table border="0" cellpadding="0" cellspacing="0" width="100%">
                      <tr>
                        <td width="78" align="center" valign="middle" class="spotlight-avatar-td" style="padding-right: 20px;">
                          ${photoSrc ? `
                            <div class="spotlight-avatar-box" style="width: 72px; height: 72px; border-radius: 50%; border: 3px solid #FF8E53; overflow: hidden; box-shadow: 0 6px 16px rgba(255,142,83,0.3); background-color: #FFFFFF;">
                              <img src="${photoSrc}" alt="${celebrantName}" style="width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 50%;" />
                            </div>
                          ` : `
                            <div class="spotlight-avatar-box" style="width: 72px; height: 72px; border-radius: 50%; background: linear-gradient(135deg, #FF6B6B, #FF8E53); color: #FFFFFF; font-size: 26px; font-weight: 800; line-height: 72px; text-align: center; box-shadow: 0 6px 16px rgba(255,107,107,0.3);">
                              ${getInitials(celebrantName)}
                            </div>
                          `}
                        </td>
                        <td valign="middle" class="spotlight-text-td">
                          <div style="font-size: 11px; font-weight: 800; color: #C2410C; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 3px;">
                            ✨ TODAY'S HONORED CELEBRANT
                          </div>
                          <div class="celebrant-name-text" style="font-size: 21px; font-weight: 800; color: #0F172A; margin-bottom: 4px; letter-spacing: -0.2px;">
                            ${celebrantName}
                          </div>
                          <div style="font-size: 13.5px; color: #64748B;">
                            Celebration Date: <strong style="color: #0F172A;">${formattedDate}</strong>
                          </div>
                          ${notesText ? `
                            <div style="font-size: 12.5px; color: #EA580C; margin-top: 6px; font-weight: 600; background: rgba(234,88,12,0.08); padding: 4px 10px; border-radius: 6px; display: inline-block;">
                              💡 ${notesText}
                            </div>
                          ` : ''}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Executive Message Body Callout -->
              <div class="quote-callout" style="background-color: #FFFDF9; border-left: 4px solid #FF8E53; border-radius: 0 10px 10px 0; padding: 18px 20px; margin: 22px 0; box-shadow: 0 2px 8px rgba(255,142,83,0.06);">
                <p style="margin: 0; font-size: 15px; line-height: 1.8; color: #334155; font-style: italic;">
                  "${wishBody}"
                </p>
              </div>

              <!-- Action Buttons (Responsive Grid & Stacking) -->
              <table border="0" cellpadding="0" cellspacing="0" width="100%" class="btn-container-table" style="margin: 26px 0 16px 0;">
                <tr>
                  <td class="btn-cell-stack" style="padding-right: 12px; padding-bottom: 8px;">
                    <a href="${chatUrl}" target="_blank" class="action-button" style="display: inline-block; background: linear-gradient(135deg, #FF6B6B 0%, #FF8E53 100%); color: #FFFFFF; text-decoration: none; padding: 13px 24px; border-radius: 10px; font-size: 14.5px; font-weight: 700; box-shadow: 0 6px 18px rgba(255,107,107,0.35); text-align: center;">
                      💬 Open Circle Chat & Wishes →
                    </a>
                  </td>
                  <td class="btn-cell-stack" style="padding-bottom: 8px;">
                    <a href="${memoriesUrl}" target="_blank" class="action-button" style="display: inline-block; background: #FFFFFF; color: #334155; text-decoration: none; padding: 12px 22px; border-radius: 10px; font-size: 14px; font-weight: 700; border: 1.5px solid #CBD5E1; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.03);">
                      📸 View Workspace Memories →
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Executive Sign-off -->
              <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #F1F5F9;">
                <p style="font-size: 14px; color: #64748B; margin: 0 0 4px 0;">
                  With warm appreciation and highest regards,
                </p>
                <p style="font-size: 16px; font-weight: 800; color: #0F172A; margin: 0;">
                  The Zenitude Circle & Team
                </p>
                <p style="font-size: 12.5px; color: #94A3B8; margin: 3px 0 0 0;">
                  Executive Workspace Community & Celebrations
                </p>
              </div>

            </td>
          </tr>

          <!-- Corporate Footer -->
          <tr>
            <td class="footer-cell" style="background-color: #F8FAFC; padding: 22px 38px; border-top: 1px solid #E2E8F0;">
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="font-size: 12px; color: #94A3B8; line-height: 1.65;">
                    © ${new Date().getFullYear()} <strong>Zenitude.ai</strong>. This milestone celebration was dispatched with care by your organization's workspace circle.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>

      </td>
    </tr>
  </table>

</body>
</html>`;
}

// ============================================================================
// TEMPLATE 2: Professional Workspace Circle Announcement / Intimation
// ============================================================================
async function generateCircleIntimationEmailHtml(birthday, daysUntil, recipientName = null, customMessage = null) {
  const formattedDate = formatDateLong(birthday.date);
  const celebrantName = birthday.name || 'Circle Colleague';
  const recipientDisplayName = recipientName ? recipientName.trim() : 'Valued Circle Member';
  const isToday = daysUntil === 0;
  const baseUrl = await getAppBaseUrl();
  const notesText = birthday.notes ? birthday.notes.trim() : '';

  let photoSrc = null;
  if (birthday.photo) {
    if (birthday.photo.startsWith('http://') || birthday.photo.startsWith('https://')) {
      photoSrc = birthday.photo;
    } else if (birthday.photo.startsWith('data:')) {
      photoSrc = birthday.id ? `${baseUrl}/api/birthdays/${birthday.id}/photo` : birthday.photo;
    } else {
      const cleanPhoto = birthday.photo.replace(/^\/+/, '').replace(/^uploads\//, '');
      photoSrc = `${baseUrl}/uploads/${cleanPhoto}`;
    }
  }

  const subjectHeader = isToday 
    ? `Today We Celebrate ${celebrantName}'s Birthday!` 
    : `Upcoming: ${celebrantName}'s Birthday in ${daysUntil} Days (${formattedDate})`;

  const bannerImgSrc = isToday
    ? `${baseUrl}/images/email-celebration-banner.svg`
    : `${baseUrl}/images/email-advance-banner.svg`;

  const bannerAlt = isToday
    ? `Happy Birthday ${celebrantName}!`
    : `Upcoming Birthday Heads-Up for ${celebrantName}`;

  const occasionBadge = isToday
    ? `<span class="badge-tag" style="display: inline-block; background: #DCFCE7; color: #15803D; font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 6px; letter-spacing: 0.8px; text-transform: uppercase; border: 1px solid rgba(21,128,61,0.2);">🎉 TODAY'S CELEBRATION</span>`
    : `<span class="badge-tag" style="display: inline-block; background: #EEF2FF; color: #4338CA; font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 6px; letter-spacing: 0.8px; text-transform: uppercase; border: 1px solid rgba(67,56,202,0.2);">⏰ ${daysUntil}-DAY ADVANCE HEADS-UP</span>`;

  const leadParagraph = isToday
    ? `We are delighted to share that today, <strong>${formattedDate}</strong>, is <strong>${celebrantName}'s birthday!</strong>`
    : `This is a quick friendly reminder that <strong>${celebrantName}'s birthday</strong> is coming up in <strong>${daysUntil} days</strong> on <strong>${formattedDate}</strong>.`;

  const actionText = isToday
    ? `Take a quick moment today to send ${celebrantName} your warm greetings, post on the circle feed, or drop a note to make their day truly special.`
    : `Please make a note on your calendar and join us in preparing warm wishes for ${celebrantName}.`;

  const customNote = customMessage ? `<div class="quote-callout" style="background-color: #F8FAFC; border-left: 4px solid #4F46E5; border-radius: 0 8px 8px 0; padding: 16px 18px; margin: 20px 0; font-size: 14.5px; color: #334155; font-style: italic;">"${customMessage}"</div>` : '';

  const gcalUrl = generateGoogleCalendarUrl(celebrantName, birthday.date);
  const chatUrl = `${baseUrl}/chat?recipient=${encodeURIComponent(celebrantName)}`;
  const homeUrl = `${baseUrl}/`;

  let actionButtonsHtml = '';
  if (isToday) {
    actionButtonsHtml = `
      <table border="0" cellpadding="0" cellspacing="0" width="100%" class="btn-container-table" style="margin: 26px 0 16px 0;">
        <tr>
          <td class="btn-cell-stack" style="padding-right: 12px; padding-bottom: 8px;">
            <a href="${chatUrl}" target="_blank" class="action-button" style="display: inline-block; background: linear-gradient(135deg, #0F172A 0%, #1E293B 100%); color: #FFFFFF; text-decoration: none; padding: 13px 24px; border-radius: 10px; font-size: 14.5px; font-weight: 700; box-shadow: 0 6px 16px rgba(15,23,42,0.25); text-align: center;">
              💬 Post Wish in Circle Chat →
            </a>
          </td>
          <td class="btn-cell-stack" style="padding-bottom: 8px;">
            <a href="${homeUrl}" target="_blank" class="action-button" style="display: inline-block; background: #FFFFFF; color: #334155; text-decoration: none; padding: 12px 22px; border-radius: 10px; font-size: 14px; font-weight: 700; border: 1.5px solid #CBD5E1; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.03);">
              🎉 Open Celebrations Hub →
            </a>
          </td>
        </tr>
      </table>
    `;
  } else {
    actionButtonsHtml = `
      <table border="0" cellpadding="0" cellspacing="0" width="100%" class="btn-container-table" style="margin: 26px 0 16px 0;">
        <tr>
          <td class="btn-cell-stack" style="padding-right: 12px; padding-bottom: 8px;">
            <a href="${gcalUrl}" target="_blank" class="action-button" style="display: inline-block; background: linear-gradient(135deg, #4F46E5 0%, #6366F1 100%); color: #FFFFFF; text-decoration: none; padding: 13px 24px; border-radius: 10px; font-size: 14.5px; font-weight: 700; box-shadow: 0 6px 18px rgba(79,70,229,0.3); text-align: center;">
              📅 Add to Google Calendar
            </a>
          </td>
          <td class="btn-cell-stack" style="padding-bottom: 8px;">
            <a href="${homeUrl}" target="_blank" class="action-button" style="display: inline-block; background: #FFFFFF; color: #334155; text-decoration: none; padding: 12px 22px; border-radius: 10px; font-size: 14px; font-weight: 700; border: 1.5px solid #CBD5E1; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.03);">
              🔍 View Birthday List →
            </a>
          </td>
        </tr>
      </table>
    `;
  }

  return `<!DOCTYPE html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no, address=no, email=no, date=no, url=no">
  <title>${subjectHeader} — Zenitude Workspace</title>
  <!--[if mso]>
  <xml>
    <o:OfficeDocumentSettings>
      <o:PixelsPerInch>96</o:PixelsPerInch>
    </o:OfficeDocumentSettings>
  </xml>
  <![endif]-->
  <style>
    /* Global Reset */
    body, table, td, p, a, li, blockquote { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; }
    table { border-collapse: collapse !important; }
    body { height: 100% !important; margin: 0 !important; padding: 0 !important; width: 100% !important; background-color: #F8FAFC; }

    /* Mobile Responsive Optimizations */
    @media only screen and (max-width: 620px) {
      .email-outer-td { padding: 12px 6px !important; }
      .email-main-table { width: 100% !important; max-width: 100% !important; border-radius: 16px !important; }
      .header-cell { padding: 20px 18px 16px 18px !important; }
      .content-cell { padding: 24px 18px 20px 18px !important; }
      .spotlight-padding-td { padding: 18px 14px !important; }
      .footer-cell { padding: 20px 18px !important; }
      .brand-title { font-size: 20px !important; }
      .badge-tag { font-size: 9.5px !important; padding: 3px 7px !important; }
      .header-date-text { font-size: 11.5px !important; }
      .salutation-title { font-size: 20px !important; }
      .spotlight-avatar-td { width: 64px !important; padding-right: 14px !important; }
      .spotlight-avatar-box { width: 60px !important; height: 60px !important; line-height: 60px !important; font-size: 20px !important; }
      .celebrant-name-text { font-size: 18px !important; }
      .btn-container-table { width: 100% !important; margin: 22px 0 12px 0 !important; }
      .btn-cell-stack { display: block !important; width: 100% !important; padding-right: 0 !important; padding-bottom: 10px !important; }
      .action-button { display: block !important; width: 100% !important; text-align: center !important; box-sizing: border-box !important; padding: 14px 18px !important; font-size: 14px !important; }
      .quote-callout { padding: 16px 16px !important; margin: 16px 0 !important; font-size: 14px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #1E293B; -webkit-font-smoothing: antialiased; line-height: 1.6;">

  <!-- Invisible Preheader for Inbox Preview -->
  <div style="display: none; font-size: 1px; color: #F8FAFC; line-height: 1px; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden;">
    Dear ${recipientDisplayName}, ${isToday ? `today is ${celebrantName}'s birthday!` : `${celebrantName}'s birthday is coming up in ${daysUntil} days.`} Open for celebration details...
  </div>

  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC;">
    <tr>
      <td align="center" class="email-outer-td" style="padding: 36px 14px;">
        
        <!-- Main Email Container -->
        <table border="0" cellpadding="0" cellspacing="0" width="100%" class="email-main-table" style="max-width: 600px; background-color: #FFFFFF; border-radius: 20px; overflow: hidden; box-shadow: 0 12px 36px rgba(15, 23, 42, 0.08); border: 1px solid #E2E8F0;">
          
          <!-- Top Indigo/Cyan/Emerald Accent Line -->
          <tr>
            <td height="6" style="background: linear-gradient(90deg, #4F46E5 0%, #06B6D4 50%, #10B981 100%);"></td>
          </tr>

          <!-- High-Res Festive Hero Banner Artwork -->
          <tr>
            <td align="center" style="padding: 0; background-color: #EEF2FF; line-height: 0;">
              <img src="${bannerImgSrc}" alt="${bannerAlt}" width="600" style="display: block; width: 100%; max-width: 600px; height: auto; border: 0;" />
            </td>
          </tr>

          <!-- Letterhead Header -->
          <tr>
            <td class="header-cell" style="padding: 24px 38px 20px 38px; border-bottom: 1px solid #F1F5F9; background: linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%);">
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td valign="middle">
                    <span class="brand-title" style="font-family: Georgia, 'Playfair Display', serif; font-size: 22px; font-weight: 800; color: #0F172A; letter-spacing: -0.2px;">Zenitude</span>
                    <span style="margin-left: 8px;">${occasionBadge}</span>
                  </td>
                  <td align="right" valign="middle" class="header-date-text" style="font-size: 13px; color: #64748B; font-weight: 600;">
                    🗓️ ${formattedDate}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Letter Content -->
          <tr>
            <td class="content-cell" style="padding: 30px 38px 26px 38px;">
              
              <!-- Salutation with Recipient's Name -->
              <h2 class="salutation-title" style="font-size: 21px; font-weight: 800; color: #0F172A; margin: 0 0 14px 0; letter-spacing: -0.3px;">
                Dear ${recipientDisplayName},
              </h2>

              <p style="font-size: 15.5px; color: #334155; margin: 0 0 14px 0; line-height: 1.75;">
                ${leadParagraph}
              </p>

              <p style="font-size: 15px; color: #475569; margin: 0 0 20px 0; line-height: 1.75;">
                ${actionText}
              </p>

              ${customNote}

              <!-- Celebrant Profile Spotlight Card with Generous Nested Padding -->
              <table border="0" cellpadding="0" cellspacing="0" width="100%" class="spotlight-card-wrapper" style="background: linear-gradient(135deg, #F8FAFC 0%, #F1F5F9 100%); border-radius: 16px; border: 1.5px solid #E2E8F0; margin: 24px 0; box-shadow: 0 4px 14px rgba(15,23,42,0.04);">
                <tr>
                  <td class="spotlight-padding-td" style="padding: 24px 26px;">
                    <table border="0" cellpadding="0" cellspacing="0" width="100%">
                      <tr>
                        <td width="78" align="center" valign="middle" class="spotlight-avatar-td" style="padding-right: 20px;">
                          ${photoSrc ? `
                            <div class="spotlight-avatar-box" style="width: 72px; height: 72px; border-radius: 50%; border: 3px solid #4F46E5; overflow: hidden; box-shadow: 0 6px 16px rgba(79,70,229,0.25); background-color: #FFFFFF;">
                              <img src="${photoSrc}" alt="${celebrantName}" style="width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 50%;" />
                            </div>
                          ` : `
                            <div class="spotlight-avatar-box" style="width: 72px; height: 72px; border-radius: 50%; background: linear-gradient(135deg, #4F46E5, #06B6D4); color: #FFFFFF; font-size: 25px; font-weight: 800; line-height: 72px; text-align: center; box-shadow: 0 6px 16px rgba(79,70,229,0.25);">
                              ${getInitials(celebrantName)}
                            </div>
                          `}
                        </td>
                        <td valign="middle" class="spotlight-text-td">
                          <div style="font-size: 11px; font-weight: 800; color: #4F46E5; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 3px;">
                            🎂 CELEBRATION SPOTLIGHT
                          </div>
                          <div class="celebrant-name-text" style="font-size: 20px; font-weight: 800; color: #0F172A; margin-bottom: 4px; letter-spacing: -0.2px;">
                            ${celebrantName}
                          </div>
                          <div style="font-size: 13.5px; color: #64748B;">
                            Celebration Date: <strong style="color: #0F172A;">${formattedDate}</strong>
                          </div>
                          ${notesText ? `
                            <div style="font-size: 12.5px; color: #4F46E5; margin-top: 6px; font-weight: 600; background: rgba(79,70,229,0.08); padding: 4px 10px; border-radius: 6px; display: inline-block;">
                              💡 ${notesText}
                            </div>
                          ` : ''}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Interactive Buttons (Responsive Grid & Stacking) -->
              ${actionButtonsHtml}

              <!-- Sign-off -->
              <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #F1F5F9;">
                <p style="font-size: 14px; color: #64748B; margin: 0 0 4px 0;">
                  Warm regards,
                </p>
                <p style="font-size: 16px; font-weight: 800; color: #0F172A; margin: 0;">
                  The Zenitude Circle Team
                </p>
                <p style="font-size: 12.5px; color: #94A3B8; margin: 3px 0 0 0;">
                  Executive Community Operations & Culture
                </p>
              </div>

            </td>
          </tr>

          <!-- Corporate Footer -->
          <tr>
            <td class="footer-cell" style="background-color: #F8FAFC; padding: 22px 38px; border-top: 1px solid #E2E8F0;">
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="font-size: 12px; color: #94A3B8; line-height: 1.65;">
                    © ${new Date().getFullYear()} <strong>Zenitude.ai</strong>. This notification was delivered to ${recipientDisplayName} as part of your organization's celebration circle.
                  </td>
                </tr>
              </table>
            </td>
        </table>

      </td>
    </tr>
  </table>

</body>
</html>`;
}

// ============================================================================
// UNIFIED EMAIL DISPATCH (Resend HTTPS API with SMTP fallback)
// ============================================================================
async function sendSingleEmailMessage({ to, subject, html, attachments = [] }) {
  const config = await getEmailConfig();
  let lastDispatchError = null;

  // 1. Brevo REST API (HTTPS - Works on Render Free without custom domain)
  if (config.brevoApiKey) {
    try {
      const toArray = (Array.isArray(to) ? to : [to]).map(item => {
        if (typeof item === 'object' && item && item.email) return item;
        const raw = String(item).trim();
        const match = raw.match(/<([^>]+)>/);
        const email = match ? match[1] : raw;
        const name = match ? raw.split('<')[0].replace(/"/g, '').trim() : undefined;
        return name ? { email, name } : { email };
      });

      const brevoAttachments = [];
      if (Array.isArray(attachments)) {
        for (const att of attachments) {
          if (att.path && fs.existsSync(att.path)) {
            const content = fs.readFileSync(att.path).toString('base64');
            brevoAttachments.push({
              name: att.filename,
              content: content
            });
          }
        }
      }

      const payload = {
        sender: {
          name: config.fromName || 'Zenitude Celebrations',
          email: config.fromEmail || 'zenitudecelebrations@gmail.com'
        },
        to: toArray,
        subject: subject,
        htmlContent: html
      };

      if (brevoAttachments.length > 0) {
        payload.attachment = brevoAttachments;
      }

      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'api-key': config.brevoApiKey
        },
        body: JSON.stringify(payload)
      });

      const resData = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(resData.message || `Brevo dispatch failed (${response.status})`);
      }

      console.log(`[Brevo API] Email delivered successfully! Message ID: ${resData.messageId || 'OK'}`);
      return resData;
    } catch (brevoErr) {
      lastDispatchError = brevoErr;
      console.warn(`[Brevo Warning] ${brevoErr.message}. Attempting fallback to Gmail SMTP...`);
    }
  }

  // 2. Resend API Dispatch
  if (config.resendApiKey) {
    try {
      const resend = new Resend(config.resendApiKey);

      const resendAttachments = [];
      if (Array.isArray(attachments)) {
        for (const att of attachments) {
          if (att.path && fs.existsSync(att.path)) {
            const content = fs.readFileSync(att.path);
            resendAttachments.push({
              filename: att.filename,
              content: content
            });
          }
        }
      }

      const toList = Array.isArray(to) ? to : [to];

      try {
        let response = await resend.emails.send({
          from: config.fromFormatted,
          to: toList,
          subject: subject,
          html: html,
          attachments: resendAttachments.length > 0 ? resendAttachments : undefined
        });

        if (response && response.error) {
          throw new Error(response.error.message || 'Resend delivery error');
        }

        return response;
      } catch (sendErr) {
        const errMsg = (sendErr.message || '').toLowerCase();
        if (errMsg.includes('domain') || errMsg.includes('verif') || errMsg.includes('validation') || errMsg.includes('403')) {
          console.warn(`[Resend] Custom domain (${config.fromEmail}) not verified. Falling back to onboarding@resend.dev...`);
          const fallbackRes = await resend.emails.send({
            from: `Zenitude Celebrations <onboarding@resend.dev>`,
            to: toList,
            subject: subject,
            html: html,
            attachments: resendAttachments.length > 0 ? resendAttachments : undefined
          });
          if (fallbackRes && fallbackRes.error) {
            throw new Error(fallbackRes.error.message);
          }
          console.log('[Resend] Delivered successfully via onboarding@resend.dev fallback!');
          return fallbackRes;
        }
        throw sendErr;
      }
    } catch (resendErr) {
      lastDispatchError = resendErr;
      console.warn(`[Resend Warning] ${resendErr.message}. Attempting fallback to Gmail SMTP...`);
    }
  }

  // 3. Nodemailer SMTP Dispatch (Direct Gmail / Custom Host)
  const transporter = await createTransport();
  if (transporter) {
    try {
      const smtpRes = await transporter.sendMail({
        from: config.fromFormatted,
        to: to,
        subject: subject,
        html: html,
        attachments: attachments
      });
      console.log(`[Gmail SMTP] Email delivered successfully! Message ID: ${smtpRes.messageId}`);
      return smtpRes;
    } catch (smtpErr) {
      console.error('[SMTP Error]:', smtpErr.message);
      throw (lastDispatchError ? new Error(`${lastDispatchError.message} (SMTP Fallback also failed: ${smtpErr.message})`) : smtpErr);
    }
  }

  if (lastDispatchError) throw lastDispatchError;
  throw new Error('No working email provider configured. Please check your Brevo or SMTP credentials.');
}

// ============================================================================
// RECIPIENT RESOLUTION & DISPATCH LOGIC
// ============================================================================
async function getAllCircleRecipients(specificRecipients = []) {
  const result = [];
  const seen = new Set();

  function addContact(name, email) {
    if (!email || !email.includes('@')) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!seen.has(cleanEmail)) {
      seen.add(cleanEmail);
      result.push({ name: name ? name.trim() : null, email: email.trim() });
    }
  }

  // 1. Central circle members directory
  try {
    const circleMembers = await db.all('SELECT name, email FROM circle_members');
    for (const m of circleMembers) addContact(m.name, m.email);
  } catch (e) {}

  // 2. Global recipients from settings
  try {
    const setting = await db.get("SELECT value FROM settings WHERE key = 'global_recipients'");
    if (setting && setting.value) {
      const lines = setting.value.split(/[,;\n\r]+/).map(e => e.trim()).filter(Boolean);
      for (const line of lines) addContact(null, line);
    }
  } catch (e) {}

  // 3. Any specific recipients
  if (Array.isArray(specificRecipients)) {
    for (const r of specificRecipients) {
      if (typeof r === 'object' && r) addContact(r.name, r.email);
      else if (typeof r === 'string') addContact(null, r);
    }
  }

  return result;
}

async function sendBirthdayReminder(birthday, recipients = [], daysUntil, customMessage = null) {
  const config = await getEmailConfig();
  const contacts = await getAllCircleRecipients(recipients);
  const celebrantDirectEmail = (birthday.email || '').trim().toLowerCase();

  if (contacts.length === 0 && !celebrantDirectEmail) {
    console.warn(`No circle members or celebrant email configured for ${birthday.name}`);
    return { success: false, error: 'No circle members configured in Auto-Trigger Directory and no direct celebrant email provided.' };
  }

  const attachments = [];
  if (birthday.photo && !birthday.photo.startsWith('http') && !birthday.photo.startsWith('data:')) {
    const photoFilename = birthday.photo.replace(/^\/+/, '').replace(/^uploads\//, '');
    const uploadsPath = (db && db.uploadsDir) ? db.uploadsDir : (process.env.VERCEL ? path.join('/tmp', 'uploads') : path.join(__dirname, '..', 'uploads'));
    const photoPath = path.join(uploadsPath, photoFilename);
    if (fs.existsSync(photoPath)) {
      attachments.push({
        filename: photoFilename,
        path: photoPath,
        cid: 'birthdayphoto'
      });
    }
  }

  const formattedDate = formatDateLong(birthday.date);
  const isToday = daysUntil === 0;

  let successCount = 0;
  let lastError = null;
  const celebrantCleanName = (birthday.name || '').trim().toLowerCase();
  let birthdayPersonDelivered = false;

  for (const contact of contacts) {
    const contactName = (contact.name || '').trim();
    const contactEmail = (contact.email || '').trim().toLowerCase();

    const isBirthdayPerson = (
      (celebrantDirectEmail && contactEmail === celebrantDirectEmail) ||
      (contactName && contactName.toLowerCase() === celebrantCleanName) ||
      (contactEmail && contactEmail.includes(celebrantCleanName.replace(/\s+/g, '')))
    );

    // Rule: The 2-day advance reminder must NOT be sent to the birthday person themselves
    if (!isToday && isBirthdayPerson) {
      console.log(`[Email Service] Skipping 2-day advance reminder for birthday celebrant (${contact.email})`);
      continue;
    }

    let subject = '';
    let htmlContent = '';

    if (isToday && isBirthdayPerson) {
      // VIP Celebrant Wish (only on their actual birthday)
      subject = `✨ Happy Birthday, ${birthday.name}! — From the Zenitude Circle`;
      htmlContent = await generateBirthdayPersonWishEmailHtml(birthday, customMessage);
      birthdayPersonDelivered = true;
    } else {
      // Circle Member Intimation
      subject = isToday
        ? `🎉 Today's Birthday in Zenitude: Celebrating ${birthday.name}!`
        : `⏰ Upcoming Birthday in Zenitude: ${birthday.name} in ${daysUntil} Days (${formattedDate})`;
      htmlContent = await generateCircleIntimationEmailHtml(birthday, daysUntil, contact.name, customMessage);
    }

    const recipientAddress = contact.name ? `"${contact.name}" <${contact.email}>` : contact.email;

    try {
      await sendSingleEmailMessage({
        to: recipientAddress,
        subject: subject,
        html: htmlContent,
        attachments: attachments
      });
      successCount++;
    } catch (err) {
      lastError = err.message;
      console.error(`[Email Service] Failed sending to ${contact.email}:`, err.message);
    }
  }

  // If today and celebrant has a direct email configured, ensure they receive their VIP Wish
  if (isToday && celebrantDirectEmail && !birthdayPersonDelivered) {
    try {
      await sendSingleEmailMessage({
        to: birthday.name ? `"${birthday.name}" <${birthday.email.trim()}>` : birthday.email.trim(),
        subject: `✨ Happy Birthday, ${birthday.name}! — From the Zenitude Circle`,
        html: await generateBirthdayPersonWishEmailHtml(birthday, customMessage),
        attachments: attachments
      });
      successCount++;
      console.log(`[Email Service] Directly sent VIP celebration wish to celebrant email: ${birthday.email}`);
    } catch (err) {
      lastError = err.message;
      console.error(`[Email Service] Failed sending direct celebrant email to ${birthday.email}:`, err.message);
    }
  }

  if (successCount === 0) {
    return {
      success: false,
      recipientCount: 0,
      error: lastError || 'Email delivery failed. Please check your Brevo Authorized IPs settings.'
    };
  }

  console.log(`[Email Service] Dispatched tailored professional emails for ${birthday.name} to ${successCount} recipients via ${config.provider.toUpperCase()}.`);
  return { success: true, recipientCount: successCount };
}

async function sendTestEmail(targetEmail) {
  const mockBirthday = {
    name: 'Aarav Sharma',
    date: '09-15',
    notes: 'Loves photography, chocolate truffles & traveling!',
    photo: null
  };

  const htmlContent = await generateCircleIntimationEmailHtml(mockBirthday, 0, 'Valued Member');

  const result = await sendSingleEmailMessage({
    to: targetEmail || 'delivered@resend.dev',
    subject: `🎉 Today's Birthday in Zenitude: Celebrating ${mockBirthday.name}!`,
    html: htmlContent
  });

  return result;
}

function calculateDaysUntil(dateStr) {
  if (!dateStr) return 999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const norm = normalizeDateStr(dateStr);
  const parts = norm.split('-').map(Number);
  let month, day;
  if (parts.length === 3) {
    // Format: YYYY-MM-DD
    month = parts[1];
    day = parts[2];
  } else if (parts.length === 2) {
    // Format: MM-DD
    month = parts[0];
    day = parts[1];
  } else {
    return 999;
  }
  
  let nextBday = new Date(today.getFullYear(), month - 1, day);
  nextBday.setHours(0, 0, 0, 0);
  
  if (nextBday < today) {
    nextBday.setFullYear(today.getFullYear() + 1);
  }
  
  const diffTime = nextBday - today;
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24)); 
  return diffDays;
}

// ============================================================================
// AUTOMATED DAILY BIRTHDAY CHECK & CRON DISPATCH
// ============================================================================
async function runDailyBirthdayCheck() {
  const config = await getEmailConfig();
  if (!config.masterReminder) {
    console.log('[Daily Check] Master reminders are disabled in settings. Skipping.');
    return { success: true, message: 'Master reminders disabled in settings', sentCount: 0 };
  }

  try {
    const birthdays = await db.all('SELECT * FROM birthdays WHERE reminder_enabled = 1');
    let totalSent = 0;
    const triggeredList = [];

    console.log(`[Daily Check] Evaluating ${birthdays.length} active celebrant(s) for notifications...`);

    for (const birthday of birthdays) {
      const daysUntil = calculateDaysUntil(birthday.date);
      const targetAlertDays = parseInt(birthday.remind_days_before !== undefined ? birthday.remind_days_before : 2, 10);
      
      // Trigger on the configured advance alert days (e.g. 2, 3, 5 days) or today (0 days)
      if (daysUntil === targetAlertDays || daysUntil === 0) {
        const typeLabel = daysUntil === 0 ? "Today's Celebration" : `${targetAlertDays}-Day Advance Heads-Up`;
        console.log(`[Daily Check] 🚀 Triggering ${typeLabel} for ${birthday.name} (${birthday.date})...`);
        
        const res = await sendBirthdayReminder(birthday, [], daysUntil);
        if (res && res.success) {
          totalSent += (res.recipientCount || 1);
          triggeredList.push({ name: birthday.name, date: birthday.date, daysUntil, count: res.recipientCount });
        } else {
          console.error(`[Daily Check Error] Failed to send reminder for ${birthday.name}:`, res ? res.error : 'Unknown error');
        }
      }
    }

    console.log(`[Daily Check Finished] Processed ${triggeredList.length} celebrant alert(s), total emails dispatched: ${totalSent}`);
    return {
      success: true,
      celebrantCount: triggeredList.length,
      sentCount: totalSent,
      triggered: triggeredList
    };
  } catch (error) {
    console.error('[Daily Check Exception]:', error);
    return { success: false, error: error.message };
  }
}

function startCronJob() {
  const cronTimezone = process.env.TIMEZONE || process.env.TZ || 'Asia/Kolkata';
  // Run daily at 07:00 AM in local timezone (0 7 * * *)
  cron.schedule('0 7 * * *', async () => {
    console.log(`[Cron 07:00 AM] Running daily automatic birthday reminder check in ${cronTimezone}...`);
    await runDailyBirthdayCheck();
  }, {
    timezone: cronTimezone
  });
  
  console.log(`Birthday reminder cron job started (runs daily at 07:00 AM ${cronTimezone}).`);
}

module.exports = {
  getEmailConfig,
  createTransport,
  sendBirthdayReminder,
  sendTestEmail,
  startCronJob,
  runDailyBirthdayCheck,
  generateBirthdayPersonWishEmailHtml,
  generateCircleIntimationEmailHtml,
  calculateDaysUntil,
  getAppBaseUrl
};
