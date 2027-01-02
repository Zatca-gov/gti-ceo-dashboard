// Vehicle photo auto-fill — pure text parser (no OCR in here).
// Input is raw OCR text from a registration card (Istimara), plate or
// vehicle photo. Output is a flat { field: value } map the generate
// form can merge into empty fields. Safe to unit-test in Node.

export const VEHICLE_TYPE_IDS = [
  'pickup-truck', 'tanker', 'water-tanker', 'diesel-tanker', 'dump-truck',
  'trailer', 'fire-truck', 'refuse-collection-vehicle', 'sweeper-truck',
  'concrete-mixer-truck', 'boom-truck',
];

const MAKES = [
  'Toyota', 'Nissan', 'Isuzu', 'Mitsubishi', 'Ford', 'Chevrolet', 'GMC',
  'Hyundai', 'Kia', 'Mercedes-Benz', 'Mercedes', 'Volvo', 'Scania', 'MAN',
  'Hino', 'UD Trucks', 'Ashok Leyland', 'Tata', 'Fuso', 'Suzuki', 'Honda',
  'Mazda', 'Dodge', 'Ram', 'Jeep', 'Land Rover', 'BMW', 'Audi', 'Volkswagen',
  'Iveco', 'Renault', 'DAF', 'Kenworth', 'Peterbilt', 'Freightliner',
  'Great Wall', 'Changan', 'MG', 'Geely', 'JAC', 'Foton', 'Sinotruk', 'Howo',
];
const MODELS = [
  'Land Cruiser', 'Hilux', 'Fortuner', 'Prado', 'Camry', 'Corolla', 'Yaris',
  'D-Max', 'MU-X', 'Patrol', 'Navara', 'Urvan', 'Pajero', 'L200', 'Triton',
  'Ranger', 'F-150', 'Silverado', 'Sierra', 'Tahoe', 'Yukon', 'Accent',
  'Elantra', 'Sonata', 'Tucson', 'Santa Fe', 'H1', 'H100', 'Cerato', 'Rio',
  'Sportage', 'Sorento', 'Actros', 'Atego', 'Canter', 'Dutro', 'Wingle',
  'Poer', 'CS75', 'Coolray', 'Emgrand', 'ZS', 'HS', 'RX8', 'Jimny', 'Swift',
  'BT-50', 'CX-5', 'Wrangler', 'Grand Cherokee', 'Defender', 'Discovery',
];
const COLOURS = [
  'White', 'Black', 'Silver', 'Grey', 'Gray', 'Red', 'Blue', 'Green',
  'Yellow', 'Orange', 'Brown', 'Beige', 'Gold', 'Golden', 'Maroon',
  'Pearl White', 'Dark Grey', 'Light Grey', 'Dark Blue', 'Light Blue',
];
const CITIES = ['Dammam', 'Riyadh', 'Jeddah', 'Jubail', 'Neom', 'Jizan', 'Khobar', 'Makkah', 'Madinah', 'Yanbu', 'Tabuk', 'Abha'];

function clean(v) {
  return String(v || '').replace(/\s+/g, ' ').replace(/^[:\-–—|]+|[:\-–—|]+$/g, '').trim();
}

// Value after a label on the same line ("Plate No: ABC 1234"), or the
// next non-empty line when the label stands alone (card layouts).
function labelled(lines, labels) {
  for (let i = 0; i < lines.length; i++) {
    for (const label of labels) {
      const re = new RegExp('^[^A-Za-z\\u0600-\\u06FF]*' + label + '(?=$|[\\s:\\-])\\s*[:\\-]?\\s*(.*)$', 'i');
      const m = lines[i].match(re);
      if (!m) continue;
      const rest = clean(m[1]);
      if (rest && rest.length > 1) return rest;
      for (let j = i + 1; j < Math.min(lines.length, i + 3); j++) {
        const next = clean(lines[j]);
        if (next && next.length > 1) return next;
      }
    }
  }
  return '';
}

export function parseVehicleText(raw) {
  const text = String(raw || '');
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const flat = lines.join(' ');
  const out = {};

  // Chassis / VIN — 17 characters, no I/O/Q. Labelled value wins.
  const vinLabel = labelled(lines, ['Chassis(?:\\s*(?:No\\.?|Number))?', 'VIN', 'رقم الهيكل', 'الشاسيه']);
  const vinInLabel = (vinLabel.match(/[A-HJ-NPR-Z0-9]{11,17}/i) || [])[0];
  const vinAnywhere = (flat.match(/\b[A-HJ-NPR-Z0-9]{17}\b/i) || [])[0];
  const chassis = (vinInLabel || vinAnywhere || '').toUpperCase();
  if (chassis.length >= 11) out.chassis = chassis;

  // Plate — Saudi plates read as letters + digits (e.g. "ABC 1234",
  // "1234 ABC", Arabic letters too). Labelled value wins.
  const plateLabel = labelled(lines, ['Plate(?:\\s*(?:No\\.?|Number))?', 'Registration(?:\\s*(?:No\\.?|Number))?', 'رقم اللوحة', 'اللوحة']);
  const plateInLabel = plateLabel && plateLabel.length <= 14 && /\d/.test(plateLabel) ? clean(plateLabel).toUpperCase() : '';
  const plateAnywhere = (flat.match(/\b[A-Z]{1,3}\s?-?\s?\d{3,4}\b/) || flat.match(/\b\d{3,4}\s?-?\s?[A-Z]{1,3}\b/) || [])[0];
  const plate = plateInLabel || (plateAnywhere ? clean(plateAnywhere).toUpperCase() : '');
  if (plate && plate !== chassis) out.plate = plate;

  // Owner / client.
  const owner = labelled(lines, ['Owner(?:\\s*Name)?', 'Registered Owner', 'Name', 'اسم المالك', 'المالك']);
  if (owner && !/^\d+$/.test(owner) && owner.length <= 60) out.owner = clean(owner.replace(/\d{6,}.*$/, ''));

  // Make — labelled first, else a known make anywhere in the text.
  let make = labelled(lines, ['Make', 'Manufacturer', 'Brand', 'الصنع', 'الماركة', 'نوع المركبة']);
  if (make) {
    const known = MAKES.find((m) => make.toLowerCase().includes(m.toLowerCase()));
    make = known || (make.length <= 30 ? clean(make.split(/\s{2,}/)[0]) : '');
  }
  if (!make) make = MAKES.find((m) => new RegExp('\\b' + m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(flat)) || '';
  if (make) out.make = make;

  // Model — labelled first, else a known model anywhere.
  let model = labelled(lines, ['Model', 'الطراز', 'الموديل']);
  if (model) {
    const known = MODELS.find((m) => model.toLowerCase().includes(m.toLowerCase()));
    model = known || (model.length <= 30 && !/^\d{4}$/.test(model) ? clean(model) : '');
  }
  if (!model) model = MODELS.find((m) => flat.toLowerCase().includes(m.toLowerCase())) || '';
  if (model) out.model = model;

  // Year — labelled first, else a plausible model year in the text.
  const yearLabel = labelled(lines, ['Model Year', 'Year of Manufacture', 'Manufacturing Year', 'Year', 'سنة الصنع', 'الموديل سنة']);
  const year = (yearLabel.match(/\b(19[89]\d|20[0-4]\d)\b/) || flat.match(/\b(20[0-4]\d)\b/) || [])[1];
  if (year) out.year = year;

  // Colour.
  let colour = labelled(lines, ['Colou?r', 'اللون']);
  if (colour) colour = COLOURS.find((c) => colour.toLowerCase().includes(c.toLowerCase())) || (colour.length <= 20 ? clean(colour) : '');
  if (!colour) colour = COLOURS.find((c) => new RegExp('\\b' + c + '\\b', 'i').test(flat)) || '';
  if (colour) out.colour = colour;

  // Serial (when it is not the chassis number itself).
  const serial = labelled(lines, ['Serial(?:\\s*(?:No\\.?|Number))?', 'الرقم التسلسلي']);
  const serialClean = (serial.match(/[A-Z0-9][A-Z0-9\-]{4,}/i) || [])[0];
  if (serialClean && serialClean.toUpperCase() !== chassis) out.serial = serialClean.toUpperCase();

  // Odometer / hour meter.
  const odo = labelled(lines, ['Odometer(?:\\s*Reading)?', 'Hour Meter', 'Mileage', 'العداد']);
  const odoNum = (odo.match(/[\d,]{3,}/) || [])[0];
  if (odoNum) out.odometer = odoNum.replace(/,/g, '') + ' km';

  // City / location.
  const city = CITIES.find((c) => new RegExp('\\b' + c + '\\b', 'i').test(flat));
  if (city) out.location = city;

  return out;
}

export const VEHICLE_FIELD_LABELS = {
  owner: 'Owner / client', plate: 'Plate number', chassis: 'Chassis / VIN',
  make: 'Make', model: 'Model', year: 'Year', colour: 'Colour',
  serial: 'Serial', odometer: 'Odometer', location: 'Location',
};
