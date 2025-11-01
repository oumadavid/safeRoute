const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

async function createAdmin() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Check if admin already exists with the new email
    const existingAdmin = await User.findOne({ email: 'test@admin.com' });
    
    if (existingAdmin) {
      console.log('⚠️  Admin user already exists!');
      console.log('📧 Email:', existingAdmin.email);
      console.log('👤 Username:', existingAdmin.username);
      console.log('🔑 Role:', existingAdmin.role);
      
      const readline = require('readline').createInterface({
        input: process.stdin,
        output: process.stdout
      });

      readline.question('\nDo you want to reset the password? (yes/no): ', async (answer) => {
        if (answer.toLowerCase() === 'yes' || answer.toLowerCase() === 'y') {
          // Update password - let the pre-save hook hash it
          existingAdmin.password = 'Daviddage@254';
          existingAdmin.role = 'admin';
          existingAdmin.isActive = true;
          await existingAdmin.save();
          
          console.log('\n✅ Admin password reset successfully!');
          console.log('═══════════════════════════════════');
          console.log('📧 Email: test@admin.com');
          console.log('👤 Username: davyAdmin');
          console.log('🔑 Password: Daviddage@254');
          console.log('═══════════════════════════════════');
          console.log('🔗 Login at: hhttps://safe-route-alpha.vercel.app/admin/login');
        } else {
          console.log('No changes made.');
        }
        
        readline.close();
        await mongoose.disconnect();
        process.exit(0);
      });
    } else {
      // Create new admin user
      // Let the pre-save hook handle password hashing
      const admin = new User({
        username: 'davyAdmin',
        email: 'test@admin.com',
        password: 'Daviddage@254', // Will be hashed by pre-save hook
        firstName: 'Davy',
        lastName: 'Admin',
        phone: '+254757093345',
        role: 'admin',
        isActive: true,
        isPremium: true
      });

      await admin.save();
      
      console.log('\n✅ Admin user created successfully!');
      console.log('═══════════════════════════════════');
      console.log('📧 Email: test@admin.com');
      console.log('👤 Username: davyAdmin');
      console.log('🔑 Password: Daviddage@254');
      console.log('═══════════════════════════════════');
      console.log('⚠️  IMPORTANT: Change this password after first login!');
      console.log('🔗 Login at: https://safe-route-alpha.vercel.app/admin/login');
      
      await mongoose.disconnect();
      process.exit(0);
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
    await mongoose.disconnect();
    process.exit(1);
  }
}

createAdmin();