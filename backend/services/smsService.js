function toE164Kenya(raw) {
  const trimmed = String(raw || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return trimmed;
  if (digits.startsWith('254') && digits.length >= 12) return `+${digits}`;
  if (digits.startsWith('0') && digits.length >= 10) return `+254${digits.slice(1)}`;
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `+254${digits}`;
  }
  if (trimmed.startsWith('+')) return `+${digits}`;
  return `+${digits}`;
}

const axios = require('axios');

const sendEmergencySMS = async (phoneNumber, userName, locationUrl) => {
  const message = locationUrl
    ? `SOS: ${userName} needs help. Live location: ${locationUrl}`
    : `SOS: ${userName} needs help. They did not share a map pin. Call them or 999.`;
  const to = toE164Kenya(phoneNumber);
  const username = process.env.AT_USERNAME;
  const apiKey = process.env.AT_API_KEY;

  if (!username || !apiKey) {
    throw new Error('Africa\'s Talking is not configured (AT_USERNAME / AT_API_KEY).');
  }

  const body = {
    username,
    to,
    message,
  };
  if (process.env.AT_SENDER_ID) {
    body.from = process.env.AT_SENDER_ID;
  }

  const response = await axios.post(
    'https://api.africastalking.com/version1/messaging',
    new URLSearchParams(body),
    {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        apiKey,
      },
    }
  );

  const recipients = response.data?.SMSMessageData?.Recipients || [];
  const failed = recipients.filter((r) => Number(r.statusCode) >= 400);
  if (recipients.length && failed.length === recipients.length) {
    throw new Error(failed[0]?.status || 'SMS was rejected');
  }

  return response.data;
};

const sendCheckinExpiredSMS = async (phoneNumber, userName, locationLabel) => {
  const place = locationLabel ? ` Last known: ${locationLabel}.` : '';
  const message = `SafeRoute: ${userName} missed their safety check-in.${place} Please contact them.`;
  const to = toE164Kenya(phoneNumber);
  const username = process.env.AT_USERNAME;
  const apiKey = process.env.AT_API_KEY;

  if (!username || !apiKey) {
    throw new Error('Africa\'s Talking is not configured (AT_USERNAME / AT_API_KEY).');
  }

  const body = {
    username,
    to,
    message,
  };
  if (process.env.AT_SENDER_ID) {
    body.from = process.env.AT_SENDER_ID;
  }

  const response = await axios.post(
    'https://api.africastalking.com/version1/messaging',
    new URLSearchParams(body),
    {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        apiKey,
      },
    }
  );

  const recipients = response.data?.SMSMessageData?.Recipients || [];
  const failed = recipients.filter((r) => Number(r.statusCode) >= 400);
  if (recipients.length && failed.length === recipients.length) {
    throw new Error(failed[0]?.status || 'SMS was rejected');
  }

  return response.data;
};

module.exports = {
  sendEmergencySMS,
  sendCheckinExpiredSMS,
  toE164Kenya,
};
