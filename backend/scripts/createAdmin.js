// Create an admin account, or turn an existing account into one.
//
//   node scripts/createAdmin.js <email> <password> [username]
//
// - New email: creates a verified, active admin with that password.
// - Existing email: makes it an admin, marks the email verified, re-activates it and clears any
//   lockout. The password is changed only when one is given (pass "-" to keep the current one).
//
// Nothing is stored in this file: the email and password come from the command line, and the
// password is never printed.
const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

async function main() {
  const [emailArg, passwordArg, usernameArg] = process.argv.slice(2);
  if (!emailArg || !passwordArg) {
    console.error('Usage: node scripts/createAdmin.js <email> <password|-> [username]');
    process.exit(1);
  }
  const email = emailArg.trim().toLowerCase();
  const password = passwordArg === '-' ? null : passwordArg;
  if (password !== null && password.length < 8) {
    console.error('Use a password of at least 8 characters.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI);
  try {
    let user = await User.findOne({ email });
    if (user) {
      if (password) user.password = password; // hashed by the pre-save hook
      user.role = 'admin';
      user.emailVerified = true;
      user.isActive = true;
      user.loginAttempts = 0;
      user.lockUntil = undefined;
      await user.save();
      console.log(`Updated ${email}: admin, email verified, active, lockout cleared${password ? ', password changed' : ''}.`);
    } else {
      if (!password) {
        console.error('No account with that email; give a password to create one.');
        process.exitCode = 1;
        return;
      }
      const username = usernameArg || `admin_${email.split('@')[0]}`.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 30);
      user = await User.create({
        username,
        email,
        password,
        firstName: 'Admin',
        lastName: 'User',
        role: 'admin',
        isActive: true,
        emailVerified: true,
      });
      console.log(`Created admin ${email} (username ${user.username}).`);
    }
    console.log('Sign in at https://safe-route-alpha.vercel.app/sys-admin-x9k2/login');
  } catch (error) {
    console.error('Error:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

main();
