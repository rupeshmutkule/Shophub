import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Order from '../models/Order.js';
import { linkGuestOrdersToUser, normalizeEmail } from '../services/orderLinkService.js';
import { storeOTP, verifyOTP, consumeVerifiedEmail } from '../services/otpService.js';

const email = normalizeEmail(`guest-link-${Date.now()}@example.com`);
const other = normalizeEmail(`other-${Date.now()}@example.com`);
let failed = 0;

function assert(name, condition) {
  if (!condition) {
    failed += 1;
    console.error('FAIL', name);
  } else {
    console.log('PASS', name);
  }
}

async function main() {
  storeOTP(email, '123456');
  assert('otp rejects wrong code', verifyOTP(email, '000000').valid === false);
  storeOTP(email, '123456');
  assert('otp accepts code', verifyOTP(`  ${email.toUpperCase()} `, '123456').valid === true);
  assert('verified email can be consumed once', consumeVerifiedEmail(email) === true);
  assert('verified email cannot be reused', consumeVerifiedEmail(email) === false);

  await mongoose.connect(process.env.MONGO_URI);
  const password = await bcrypt.hash('test-pass', 8);
  const user = await User.create({
    firstName: 'Guest',
    lastName: 'Tester',
    email,
    password,
    userType: 'user',
    emailVerified: false,
  });

  const guestOrders = await Order.create([
    { email, customerName: 'Guest', items: [{ name: 'Mug', price: 10, quantity: 1 }], total: 10, placedByType: 'guest', sessionId: 'old-session' },
    { email: ` ${email.toUpperCase()} `, customerName: 'Guest', items: [{ name: 'Cup', price: 20, quantity: 2 }], total: 40, placedByType: 'guest', sessionId: 'old-session-2' },
    { email: other, customerName: 'Someone', items: [{ name: 'Shirt', price: 30, quantity: 1 }], total: 30, placedByType: 'guest' },
  ]);

  const blocked = await linkGuestOrdersToUser(user);
  assert('unverified account does not claim orders', blocked.linked === 0);

  user.emailVerified = true;
  await user.save();
  const linked = await linkGuestOrdersToUser(user);
  assert('verified login links both guest orders', linked.linked === 2);
  const again = await linkGuestOrdersToUser(user);
  assert('linking again does not duplicate', again.linked === 0);

  const owned = await Order.find({ userId: user._id });
  assert('account sees both saved orders', owned.length === 2);
  const stranger = await Order.findOne({ email: other });
  assert('different email stays unlinked', !stranger.userId);

  const direct = await Order.create({
    email,
    customerName: 'Member',
    userId: user._id,
    placedByType: 'user',
    items: [{ name: 'Later', price: 5, quantity: 1 }],
    total: 5,
  });
  const after = await linkGuestOrdersToUser(user);
  assert('already linked order is left alone', after.linked === 0);
  const stillOne = await Order.countDocuments({ _id: direct._id, userId: user._id });
  assert('logged-in order keeps the user id', stillOne === 1);

  await Order.deleteMany({ _id: { $in: [...guestOrders.map((o) => o._id), direct._id] } });
  await User.deleteOne({ _id: user._id });
  await mongoose.disconnect();

  if (failed) {
    console.error(`${failed} assertion(s) failed`);
    process.exit(1);
  }
  console.log('Guest order linking tests passed');
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
