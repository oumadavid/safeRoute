const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

async function fixUserRole() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Find the user
    const user = await User.findOne({ email: 'test@admin.com' });
    
    if (!user) {
      console.log('❌ User not found with email: test@admin.com');
      await mongoose.disconnect();
      process.exit(1);
    }

    console.log('📊 Current User Status:');
    console.log('   Email:', user.email);
    console.log('   Username:', user.username);
    console.log('   Current Role:', user.role);
    console.log('   Is Active:', user.isActive);
    console.log('');

    // Update role to admin
    console.log('🔧 Updating role to admin...');
    user.role = 'admin';
    user.isActive = true;
    await user.save();

    console.log('✅ User updated successfully!\n');
    console.log('═══════════════════════════════════');
    console.log('📧 Email: test@admin.com');
    console.log('👤 Username:', user.username);
    console.log('🔑 Password: Daviddage@254');
    console.log('🛡️  Role: admin');
    console.log('✓  Active: true');
    console.log('═══════════════════════════════════');
    console.log('🔗 Login at: https://safe-route-alpha.vercel.app/admin/login\n');

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    await mongoose.disconnect();
    process.exit(1);
  }
}

fixUserRole();