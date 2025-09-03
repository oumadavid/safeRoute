const fs = require('fs');
const path = require('path');

const routesDir = path.join(__dirname, 'routes');

console.log(`🔍 Looking for routes in: ${routesDir}`);

if (!fs.existsSync(routesDir)) {
    console.error('❌ Routes directory does NOT exist. Check your path.');
    process.exit(1);
}

const files = fs.readdirSync(routesDir);

if (files.length === 0) {
    console.warn('⚠️ No files found in routes directory.');
} else {
    console.log(`✅ Found ${files.length} route files:`, files);
}

console.log('\n🔍 Checking route exports...\n');

files.forEach(file => {
    const filePath = path.join(routesDir, file);
    try {
        const routeModule = require(filePath);

        if (typeof routeModule === 'function') {
            console.log(`✅ ${file} exports a valid router`);
        } else {
            console.error(`❌ ${file} does NOT export a valid router. Exported type: ${typeof routeModule}`);
            console.error('   Fix: Ensure the file ends with "module.exports = router;"');
        }
    } catch (err) {
        console.error(`⚠️ Error loading ${file}: ${err.message}`);
    }
});

console.log('\n✅ Route check complete!');
