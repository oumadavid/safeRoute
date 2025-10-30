const axios = require('axios');

class SMSService {
  constructor() {
    // You'll need to sign up for one of these services
    this.provider = process.env.SMS_PROVIDER || "africas_talking"; // 'africas_talking' or 'twilio'
    this.apiKey = process.env.SMS_API_KEY;
    this.apiSecret = process.env.SMS_API_SECRET;
  }

  async sendEmergencySMS(phoneNumber, userName, locationUrl) {
    try {
      const message = `🚨 EMERGENCY SOS: ${userName} has triggered an emergency alert. Location: ${locationUrl}. Please respond immediately!`;

      // Africa's Talking (Recommended for Kenya)
      if (this.provider === 'africas_talking') {
        return await this.sendViaAfricasTalking(phoneNumber, message);
      }
      
      // Twilio
      else if (this.provider === 'twilio') {
        return await this.sendViaTwilio(phoneNumber, message);
      }
      
      // Fallback - log to console (for development)
      else {
        console.log(`📱 SMS to ${phoneNumber}: ${message}`);
        return { success: true, message: 'SMS logged (development mode)' };
      }
      
    } catch (error) {
      console.error('SMS sending failed:', error);
      throw error;
    }
  }

  async sendViaAfricasTalking(phoneNumber, message) {
    // Africa's Talking is great for Kenyan numbers
    const response = await axios.post(
      'https://api.africastalking.com/version1/messaging',
      new URLSearchParams({
        username: process.env.AT_USERNAME,
        to: phoneNumber,
        message: message,
        // from: process.env.AT_SENDER_ID || 'SafeRoute'
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'apiKey': process.env.AT_API_KEY
        }
      }
    );
    
    return response.data;
  }

  async sendViaTwilio(phoneNumber, message) {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    
    const client = require('twilio')(accountSid, authToken);
    
    const response = await client.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: phoneNumber
    });
    
    return response;
  }
}

module.exports = new SMSService();