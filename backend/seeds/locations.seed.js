require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const Location = require('../models/Location');

const seedData = [
  // JKUAT Campus
  { name: 'JKUAT Main Gate',             lat: -1.1016667, lng: 37.0141667, type: 'university', description: 'Main entrance to JKUAT' },
  { name: 'JKUAT Main Campus',           lat: -1.0920284, lng: 37.0129461, type: 'university', description: 'Central campus area' },
  { name: 'JKUAT Library',               lat: -1.0968826, lng: 37.0152994, type: 'university', description: 'Main university library' },
  { name: 'JKUAT Administration Block',  lat: -1.09712,   lng: 37.01548,   type: 'university', description: 'Admin offices' },
  { name: 'JKUAT Student Centre',        lat: -1.09780,   lng: 37.01490,   type: 'university', description: 'Student union building' },
  { name: 'JKUAT Hostels Complex',       lat: -1.09850,   lng: 37.01420,   type: 'university', description: 'Student accommodation' },
  { name: 'JKUAT Gate C',               lat: -1.10120,   lng: 37.01310,   type: 'university', description: 'Alternative campus entrance' },
  { name: 'JKUAT School of Engineering', lat: -1.09640,   lng: 37.01595,   type: 'university', description: 'Engineering faculty' },
  { name: 'JKUAT Juja Farm',            lat: -1.08720,   lng: 37.01680,   type: 'university', description: 'Agricultural research farm' },
  { name: 'JKUAT Hospital',             lat: -1.0965371, lng: 37.0128971, type: 'hospital',   description: 'University teaching hospital' },
  { name: 'JKUAT Chapel',              lat: -1.09800,   lng: 37.01500,   type: 'religious',  description: 'University chapel' },
  { name: 'JKUAT Sports Ground',        lat: -1.09830,   lng: 37.01530,   type: 'sports',     description: 'University sports fields' },
  { name: 'JKUAT Cafeteria',           lat: -1.09760,   lng: 37.01520,   type: 'restaurant', description: 'Main campus cafeteria' },

  // Juja Town Centre
  { name: 'Juja Town Centre',    lat: -1.1015,  lng: 37.0159,  type: 'commercial', description: 'Main town shopping area' },
  { name: 'Juja City Mall',      lat: -1.1185556, lng: 37.0085463, type: 'shopping',   description: 'Shopping mall on Thika Road' },
  { name: 'Juja Square',         lat: -1.10120, lng: 37.01650, type: 'shopping',   description: 'Shopping complex' },
  { name: 'Juja Matatu Stage',   lat: -1.10080, lng: 37.01580, type: 'transport',  description: 'Main matatu terminus' },
  { name: 'Juja Police Station', lat: -1.10124, lng: 37.02285, type: 'police',     description: 'Police station' },
  { name: 'Juja Post Office',    lat: -1.10050, lng: 37.01620, type: 'services',   description: 'Post office' },

  // Markets
  { name: 'Gachororo Market',        lat: -1.088957, lng: 37.019743, type: 'market', description: 'Local fresh produce market' },
  { name: 'Kalimoni Market',         lat: -1.10800,  lng: 37.02800,  type: 'market', description: 'Market near Kalimoni estate' },
  { name: 'Juja Fresh Produce Market', lat: -1.10050, lng: 37.01610, type: 'market', description: 'Daily fresh market' },

  // Residential Areas
  { name: 'Juja Kalimoni Estate',    lat: -1.10800, lng: 37.02800, type: 'residential', description: 'Residential estate' },
  { name: 'Gachororo Estate',        lat: -1.09100, lng: 37.02100, type: 'residential', description: 'Housing estate' },
  { name: 'Juja Kenyatta Road Area', lat: -1.10100, lng: 37.01700, type: 'residential', description: 'Along main road' },
  { name: 'Gate B Area',             lat: -1.10350, lng: 37.01300, type: 'residential', description: 'Near JKUAT Gate B' },
  { name: 'Theta Estate',            lat: -1.09350, lng: 37.01350, type: 'residential', description: 'Student housing area' },
  { name: 'Juja Stage Area',         lat: -1.10080, lng: 37.01600, type: 'residential', description: 'Around transport hub' },
  { name: 'Mirimaini Estate',        lat: -1.09500, lng: 37.02200, type: 'residential', description: 'Residential neighborhood' },
  { name: 'Mugutha Estate',          lat: -1.09700, lng: 37.02600, type: 'residential', description: 'Quiet residential area' },

  // Educational Institutions
  { name: 'Zetech University Juja Campus', lat: -1.09320, lng: 37.01720, type: 'university', description: 'Private university' },
  { name: 'Juja Primary School',       lat: -1.1202486, lng: 37.0060982, type: 'school', description: 'Public primary school near Thika Road' },
  { name: 'Juja High School',          lat: -1.10580, lng: 37.02200, type: 'school', description: 'Public secondary school' },
  { name: 'Gachororo Primary School',  lat: -1.09150, lng: 37.02050, type: 'school', description: 'Community primary school' },

  // Health Facilities
  { name: 'Juja Health Centre',     lat: -1.10200, lng: 37.01820, type: 'hospital', description: 'Public health center' },
  { name: 'Gachororo Dispensary',   lat: -1.09100, lng: 37.02100, type: 'hospital', description: 'Community dispensary' },
  { name: 'Kalimoni Clinic',        lat: -1.10750, lng: 37.02900, type: 'hospital', description: 'Private clinic' },

  // Religious Centers
  { name: 'ACK Church Juja',         lat: -1.10150, lng: 37.01680, type: 'religious', description: 'Anglican church' },
  { name: 'Catholic Church Juja',    lat: -1.10280, lng: 37.01950, type: 'religious', description: 'St. Francis Catholic Church' },
  { name: 'Juja Mosque',             lat: -1.10070, lng: 37.01630, type: 'religious', description: 'Main mosque' },
  { name: 'Redeemed Gospel Church',  lat: -1.10380, lng: 37.01850, type: 'religious', description: 'Pentecostal church' },

  // Banks & ATMs
  { name: 'Equity Bank Juja',       lat: -1.1065114, lng: 37.0152907, type: 'bank', description: 'Bank branch with ATM on Thika Road' },
  { name: 'KCB Juja',              lat: -1.1002553, lng: 37.0149073, type: 'bank', description: 'KCB JKUAT branch on Gachororo Road' },
  { name: 'Co-operative Bank Juja', lat: -1.10060, lng: 37.01620, type: 'bank', description: 'Bank branch with ATM' },
  { name: 'Family Bank Juja',       lat: -1.10010, lng: 37.01560, type: 'bank', description: 'Bank branch' },

  // Restaurants & Eateries
  { name: 'Java House Juja',    lat: -1.10030, lng: 37.01590, type: 'restaurant', description: 'Coffee house & restaurant' },
  { name: 'Chicken Inn Juja',   lat: -1.10050, lng: 37.01570, type: 'restaurant', description: 'Fast food restaurant' },
  { name: 'Galitos Juja',      lat: -1.10020, lng: 37.01600, type: 'restaurant', description: 'Chicken restaurant' },
  { name: 'Pizza Inn Juja',    lat: -1.10010, lng: 37.01580, type: 'restaurant', description: 'Pizza restaurant' },
  { name: 'Dormans Juja',      lat: -1.10035, lng: 37.01610, type: 'restaurant', description: 'Coffee shop' },

  // Pharmacies
  { name: 'Goodlife Pharmacy Juja', lat: -1.10000, lng: 37.01550, type: 'pharmacy', description: 'Pharmacy & health store' },
  { name: 'JKUAT Pharmacy',         lat: -1.09780, lng: 37.01560, type: 'pharmacy', description: 'Campus pharmacy' },
  { name: 'Lifespring Pharmacy',    lat: -1.10090, lng: 37.01680, type: 'pharmacy', description: 'Community pharmacy' },

  // Gas Stations
  { name: 'Total Petrol Station Juja', lat: -1.09550, lng: 37.01780, type: 'fuel', description: 'Petrol station with shop' },
  { name: 'Shell Juja',              lat: -1.10300, lng: 37.01900, type: 'fuel', description: 'Petrol station' },
  { name: 'Rubis Juja',             lat: -1.09600, lng: 37.01800, type: 'fuel', description: 'Petrol station' },

  // Sports & Recreation
  { name: 'Juja Stadium',       lat: -1.10420, lng: 37.01900, type: 'sports', description: 'Public sports stadium' },
  { name: 'Juja Gym & Fitness', lat: -1.10150, lng: 37.01700, type: 'sports', description: 'Fitness center' },

  // Supermarkets
  { name: 'Naivas Supermarket Juja', lat: -1.1185556, lng: 37.0085463, type: 'shopping', description: 'Naivas at Juja City Mall' },
  { name: 'Quickmart Juja',          lat: -1.10030, lng: 37.01570, type: 'shopping', description: 'Supermarket' },
  { name: 'Tumaini Supermarket',     lat: -1.10000, lng: 37.01540, type: 'shopping', description: 'Local supermarket' },

  // Other Services
  { name: 'Juja Cyber Cafe',   lat: -1.10020, lng: 37.01560, type: 'services', description: 'Internet cafe & printing' },
  { name: 'M-Pesa Agents Juja', lat: -1.10010, lng: 37.01550, type: 'services', description: 'Mobile money services' },
  { name: 'Juja Barber Shop',  lat: -1.10000, lng: 37.01530, type: 'services', description: 'Barbershop' },
  { name: 'Juja Salon',        lat: -1.10025, lng: 37.01570, type: 'services', description: 'Hair salon' },
];

async function seed() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI not set in environment');
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    let upserted = 0;
    for (const loc of seedData) {
      await Location.updateOne(
        { name: loc.name, source: 'seeded' },
        {
          $set: {
            location: { type: 'Point', coordinates: [loc.lng, loc.lat] },
            type: loc.type,
            description: loc.description,
            isVerified: true,
            isActive: true,
            source: 'seeded',
          },
          $setOnInsert: { visitCount: 0 },
        },
        { upsert: true }
      );
      upserted += 1;
    }

    console.log(`✅ Upserted ${upserted} seeded locations`);
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exit(1);
  }
}

if (require.main === module) {
  seed();
}

module.exports = { seedData, seed };
