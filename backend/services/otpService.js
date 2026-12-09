// In-memory OTP storage (for production, use Redis or database)
const otpStore = new Map();

// Generate 6-digit OTP
export const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

const verifiedEmails = new Map();

export const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

// Store OTP with expiration (10 minutes)
export const storeOTP = (email, otp) => {
  const key = normalizeEmail(email);
  const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
  otpStore.set(key, { otp, expiresAt });
  
  // Auto-cleanup after expiration
  setTimeout(() => {
    otpStore.delete(key);
  }, 10 * 60 * 1000);
};

// Verify OTP
export const verifyOTP = (email, otp) => {
  const key = normalizeEmail(email);
  const stored = otpStore.get(key);
  
  if (!stored) {
    return { valid: false, message: 'OTP not found or expired' };
  }
  
  if (Date.now() > stored.expiresAt) {
    otpStore.delete(key);
    return { valid: false, message: 'OTP expired' };
  }
  
  if (stored.otp !== String(otp).trim()) {
    return { valid: false, message: 'Invalid OTP' };
  }
  
  otpStore.delete(key);
  verifiedEmails.set(key, Date.now() + 30 * 60 * 1000);
  return { valid: true, message: 'OTP verified successfully' };
};

export const consumeVerifiedEmail = (email) => {
  const key = normalizeEmail(email);
  const expiresAt = verifiedEmails.get(key);
  if (!expiresAt || Date.now() > expiresAt) {
    verifiedEmails.delete(key);
    return false;
  }
  verifiedEmails.delete(key);
  return true;
};

// Clear OTP (for cleanup)
export const clearOTP = (email) => {
  otpStore.delete(normalizeEmail(email));
};
