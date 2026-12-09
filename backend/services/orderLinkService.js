import Order from '../models/Order.js';
import { normalizeEmail } from './otpService.js';

export { normalizeEmail };

export async function linkGuestOrdersToUser(user) {
  if (!user?._id || !user?.email) {
    return { linked: 0 };
  }
  if (user.emailVerified === false) {
    return { linked: 0 };
  }

  const email = normalizeEmail(user.email);
  const placedByType = user.userType === 'agent' ? 'agent' : 'user';

  const result = await Order.updateMany(
    {
      email,
      $or: [{ userId: { $exists: false } }, { userId: null }],
    },
    {
      $set: {
        userId: user._id,
        placedByType,
      },
    }
  );

  return { linked: result.modifiedCount || 0, email };
}
