require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const Location = require('../models/Location');

const seedData = [
  // JKUAT Campus
  { name: 'JKUAT Main Gate', lat: -1.0956, lng: 37.0143, type: 'university', description: 'Main entrance to JKUAT' },
  { name: 'JKUAT Main Campus', lat: -1.1006, lng: 37.0154, type: 'university', description: 'Central campus area' },
  { name: 'JKUAT Library', lat: -1.1008, lng: 37.0151, type: 'university', description: 'Main university library' },
  { name: 'JKUAT Administration Block', lat: -1.1003, lng: 37.0156, type: 'university', description: 'Admin offices' },
  { name: 'JKUAT Student Centre', lat: -1.1012, lng: 37.0149, type: 'university', description: 'Student union building' },
  { name: 'JKUAT Hostels Complex', lat: -1.1025, lng: 37.0145, type: 'university', description: 'Student accommodation' },
  { name: 'JKUAT Gate C', lat: -1.1042, lng: 37.0138, type: 'university', description: 'Alternative campus entrance' },
  { name: 'JKUAT School of Engineering', lat: -1.0998, lng: 37.0158, type: 'university', description: 'Engineering faculty' },
  { name: 'JKUAT Juja Farm', lat: -1.0920, lng: 37.0165, type: 'university', description: 'Agricultural research farm' },
  { name: 'JKUAT Hospital', lat: -1.0995, lng: 37.0162, type: 'hospital', description: 'University teaching hospital' },
  { name: 'JKUAT Chapel', lat: -1.1010, lng: 37.0150, type: 'religious', description: 'University chapel' },
  { name: 'JKUAT Sports Ground', lat: -1.1015, lng: 37.0153, type: 'sports', description: 'University sports fields' },
  { name: 'JKUAT Cafeteria', lat: -1.1007, lng: 37.0152, type: 'restaurant', description: 'Main campus cafeteria' },

  // Juja Town Centre
  { name: 'Juja Town Centre', lat: -1.1032, lng: 37.0207, type: 'commercial', description: 'Main town shopping area' },
  { name: 'Juja City Mall', lat: -1.1029, lng: 37.0210, type: 'shopping', description: 'Main shopping mall' },
  { name: 'Juja Square', lat: -1.1035, lng: 37.0213, type: 'shopping', description: 'Shopping complex' },
  { name: 'Juja Matatu Stage', lat: -1.1028, lng: 37.0205, type: 'transport', description: 'Main matatu terminus' },
  { name: 'Juja Police Station', lat: -1.1038, lng: 37.0208, type: 'police', description: 'Police station' },
  { name: 'Juja Post Office', lat: -1.1031, lng: 37.0209, type: 'services', description: 'Post office' },

  // Markets
  { name: 'Gachororo Market', lat: -1.1072, lng: 37.0228, type: 'market', description: 'Local fresh produce market' },
  { name: 'Kalimoni Market', lat: -1.1118, lng: 37.0315, type: 'market', description: 'Large community market' },
  { name: 'Juja Fresh Produce Market', lat: -1.1025, lng: 37.0202, type: 'market', description: 'Daily fresh market' },

  // Residential Areas
  { name: 'Juja Kalimoni Estate', lat: -1.1115, lng: 37.0310, type: 'residential', description: 'Residential estate' },
  { name: 'Gachororo Estate', lat: -1.1075, lng: 37.0232, type: 'residential', description: 'Housing estate' },
  { name: 'Juja Kenyatta Road Area', lat: -1.1020, lng: 37.0198, type: 'residential', description: 'Along main road' },
  { name: 'Gate B Area', lat: -1.1048, lng: 37.0142, type: 'residential', description: 'Near JKUAT Gate B' },
  { name: 'Theta Estate', lat: -1.0968, lng: 37.0148, type: 'residential', description: 'Student housing area' },
  { name: 'Juja Stage Area', lat: -1.1030, lng: 37.0206, type: 'residential', description: 'Around transport hub' },
  { name: 'Mirimaini Estate', lat: -1.1088, lng: 37.0245, type: 'residential', description: 'Residential neighborhood' },
  { name: 'Mugutha Estate', lat: -1.1095, lng: 37.0288, type: 'residential', description: 'Quiet residential area' },

  // Educational Institutions
  { name: 'Zetech University Juja Campus', lat: -1.0965, lng: 37.0178, type: 'university', description: 'Private university' },
  { name: 'Juja Primary School', lat: -1.1042, lng: 37.0218, type: 'school', description: 'Public primary school' },
  { name: 'Juja High School', lat: -1.1078, lng: 37.0242, type: 'school', description: 'Public secondary school' },
  { name: 'Gachororo Primary School', lat: -1.1070, lng: 37.0230, type: 'school', description: 'Community primary school' },

  // Health Facilities
  { name: 'Juja Health Centre', lat: -1.1040, lng: 37.0215, type: 'hospital', description: 'Public health center' },
  { name: 'Gachororo Dispensary', lat: -1.1074, lng: 37.0235, type: 'hospital', description: 'Community dispensary' },
  { name: 'Kalimoni Clinic', lat: -1.1112, lng: 37.0308, type: 'hospital', description: 'Private clinic' },

  // Religious Centers
  { name: 'ACK Church Juja', lat: -1.1033, lng: 37.0211, type: 'religious', description: 'Anglican church' },
  { name: 'Catholic Church Juja', lat: -1.1048, lng: 37.0222, type: 'religious', description: 'St. Francis Catholic Church' },
  { name: 'Juja Mosque', lat: -1.1027, lng: 37.0208, type: 'religious', description: 'Main mosque' },
  { name: 'Redeemed Gospel Church', lat: -1.1062, lng: 37.0225, type: 'religious', description: 'Pentecostal church' },

  // Banks & ATMs
  { name: 'Equity Bank Juja', lat: -1.1028, lng: 37.0207, type: 'bank', description: 'Bank branch with ATM' },
  { name: 'KCB Juja', lat: -1.1030, lng: 37.0209, type: 'bank', description: 'Bank branch with ATM' },
  { name: 'Co-operative Bank Juja', lat: -1.1034, lng: 37.0212, type: 'bank', description: 'Bank branch with ATM' },
  { name: 'Family Bank Juja', lat: -1.1026, lng: 37.0204, type: 'bank', description: 'Bank branch' },

  // Restaurants & Eateries
  { name: 'Java House Juja', lat: -1.1031, lng: 37.0210, type: 'restaurant', description: 'Coffee house & restaurant' },
  { name: 'Chicken Inn Juja', lat: -1.1029, lng: 37.0208, type: 'restaurant', description: 'Fast food restaurant' },
  { name: 'Galitos Juja', lat: -1.1032, lng: 37.0211, type: 'restaurant', description: 'Chicken restaurant' },
  { name: 'Pizza Inn Juja', lat: -1.1028, lng: 37.0209, type: 'restaurant', description: 'Pizza restaurant' },
  { name: 'Dormans Juja', lat: -1.1033, lng: 37.0212, type: 'restaurant', description: 'Coffee shop' },

  // Pharmacies
  { name: 'Goodlife Pharmacy Juja', lat: -1.1027, lng: 37.0206, type: 'pharmacy', description: 'Pharmacy & health store' },
  { name: 'JKUAT Pharmacy', lat: -1.1000, lng: 37.0160, type: 'pharmacy', description: 'Campus pharmacy' },
  { name: 'Lifespring Pharmacy', lat: -1.1036, lng: 37.0214, type: 'pharmacy', description: 'Community pharmacy' },

  // Gas Stations
  { name: 'Total Petrol Station Juja', lat: -1.0988, lng: 37.0185, type: 'fuel', description: 'Petrol station with shop' },
  { name: 'Shell Juja', lat: -1.1045, lng: 37.0220, type: 'fuel', description: 'Petrol station' },
  { name: 'Rubis Juja', lat: -1.0992, lng: 37.0188, type: 'fuel', description: 'Petrol station' },

  // Sports & Recreation
  { name: 'Juja Stadium', lat: -1.1055, lng: 37.0218, type: 'sports', description: 'Public sports stadium' },
  { name: 'Juja Gym & Fitness', lat: -1.1035, lng: 37.0213, type: 'sports', description: 'Fitness center' },

  // Supermarkets
  { name: 'Naivas Supermarket Juja', lat: -1.1030, lng: 37.0210, type: 'shopping', description: 'Large supermarket' },
  { name: 'Quickmart Juja', lat: -1.1032, lng: 37.0211, type: 'shopping', description: 'Supermarket' },
  { name: 'Tumaini Supermarket', lat: -1.1025, lng: 37.0205, type: 'shopping', description: 'Local supermarket' },

  // Other Services
  { name: 'Juja Cyber Cafe', lat: -1.1029, lng: 37.0207, type: 'services', description: 'Internet cafe & printing' },
  { name: 'M-Pesa Agents Juja', lat: -1.1028, lng: 37.0206, type: 'services', description: 'Mobile money services' },
  { name: 'Juja Barber Shop', lat: -1.1026, lng: 37.0204, type: 'services', description: 'Barbershop' },
  { name: 'Juja Salon', lat: -1.1031, lng: 37.0209, type: 'services', description: 'Hair salon' },
];

async function seed() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI not set in environment');
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    const existing = await Location.countDocuments({ source: 'seeded' });
    if (existing > 0) {
      console.log(`Seed skipped: ${existing} seeded locations already exist`);
      process.exit(0);
    }

    const docs = seedData.map(loc => ({
      name: loc.name,
      location: { type: 'Point', coordinates: [loc.lng, loc.lat] },
      type: loc.type,
      description: loc.description,
      source: 'seeded',
      isVerified: true,
      isActive: true,
      visitCount: 0
    }));

    await Location.insertMany(docs);
    console.log(`✅ Seeded ${docs.length} locations successfully`);
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exit(1);
  }
}

seed();
