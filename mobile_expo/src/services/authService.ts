const EMAILJS_URL = 'https://api.emailjs.com/api/v1.0/email/send';
const EMAILJS_SERVICE_ID = 'service_k5niwaf';
const EMAILJS_TEMPLATE_ID = 'template_wmzaqcj';
const EMAILJS_USER_ID = 'vKe5bwB4CwLtJPVEm';

export async function sendEmailOtpViaEmailJS(email: string): Promise<string> {
  const otpCode = String(Math.floor(100000 + Math.random() * 900000));
  const expiryDateTime = new Date(Date.now() + 15 * 60 * 1000);
  const h = expiryDateTime.getHours();
  const hour = h > 12 ? h - 12 : h === 0 ? 12 : h;
  const minute = String(expiryDateTime.getMinutes()).padStart(2, '0');
  const period = h >= 12 ? 'PM' : 'AM';
  const expiryTimeString = `${hour}:${minute} ${period}`;

  const resp = await fetch(EMAILJS_URL, {
    method: 'POST',
    headers: {
      origin: 'http://localhost',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      service_id: EMAILJS_SERVICE_ID,
      template_id: EMAILJS_TEMPLATE_ID,
      user_id: EMAILJS_USER_ID,
      template_params: {
        to_email: email,
        user_email: email,
        email,
        reply_to: email,
        message: `Your verification code is: ${otpCode}. This code will expire in 15 minutes.`,
        otp_code: otpCode,
        otp: otpCode,
        otpCode,
        OTP: otpCode,
        OTP_CODE: otpCode,
        verification_code: otpCode,
        verificationCode: otpCode,
        code: otpCode,
        user_otp: otpCode,
        userOtp: otpCode,
        expiry: expiryTimeString,
        expiry_time: expiryTimeString,
        expiryTime: expiryTimeString,
        valid_till: expiryTimeString,
        validTill: expiryTimeString,
        time: expiryTimeString,
        date: expiryTimeString,
        expires: expiryTimeString,
        valid_until: expiryTimeString,
        validUntil: expiryTimeString,
      },
    }),
  });

  if (!resp.ok) {
    throw new Error('Failed to send OTP email via EmailJS');
  }
  return otpCode;
}
