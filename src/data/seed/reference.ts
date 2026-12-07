import type { SeedIndustry } from '../types/organization'

/**
 * Name pools and small reference lists the generators draw from. Everything
 * here is invented. No real person, company or brand is meant.
 */

export const FIRST_NAMES = [
  'Ana', 'Ivan', 'Marko', 'Petra', 'Luka', 'Maja', 'Josip', 'Ivana', 'Tomislav', 'Katarina', 'Filip', 'Lucija', 'Ante', 'Marija',
  'Dario', 'Nika', 'Bruno', 'Sara', 'Karlo', 'Lana', 'Matej', 'Ema', 'Nikola', 'Tena', 'Stjepan', 'Dora', 'Hrvoje', 'Iva',
  'Domagoj', 'Lea', 'Zoran', 'Mirna', 'Davor', 'Jelena', 'Goran', 'Vesna', 'Krešimir', 'Martina', 'Igor', 'Tea', 'Roko', 'Klara',
  'Vedran', 'Paula', 'Mislav', 'Hana', 'Borna', 'Lara', 'Toni', 'Mia', 'Leon', 'Nina', 'Fran', 'Ela', 'Jakov', 'Rita', 'Duje',
  'Marta', 'Lovro', 'Vita',
]

export const SURNAMES = [
  'Horvat', 'Kovačević', 'Babić', 'Marić', 'Jurić', 'Novak', 'Kovačić', 'Knežević', 'Vuković', 'Marković', 'Petrović', 'Matić',
  'Tomić', 'Pavlović', 'Kovač', 'Božić', 'Blažević', 'Grgić', 'Pavić', 'Radić', 'Perić', 'Filipović', 'Šarić', 'Lovrić', 'Vidović',
  'Perković', 'Popović', 'Bošnjak', 'Jukić', 'Barišić', 'Lončar', 'Kralj', 'Radman', 'Zorić', 'Barić', 'Šimić', 'Tadić', 'Ćosić',
  'Mandić', 'Vidaković', 'Brkić', 'Dujmović', 'Galić', 'Herceg', 'Ivanković', 'Jelić', 'Klarić', 'Ljubić', 'Mihaljević', 'Nikolić',
  'Orešković', 'Posavec', 'Rukavina', 'Sertić', 'Turković', 'Uzelac', 'Vrdoljak', 'Zadro', 'Žagar', 'Bilić',
]

/** Hotel guests come from further away. */
export const FOREIGN_GUESTS: { country: string; city: string; first: string[]; last: string[] }[] = [
  { country: 'Germany', city: 'Munich', first: ['Lukas', 'Anna', 'Hans', 'Sophie', 'Jonas', 'Lena', 'Felix', 'Greta'], last: ['Bauer', 'Schmidt', 'Weber', 'Fischer', 'Meyer', 'Wagner', 'Hoffmann', 'Keller'] },
  { country: 'Austria', city: 'Vienna', first: ['Florian', 'Julia', 'Tobias', 'Katharina', 'Stefan', 'Marlene', 'Paul', 'Valentina'], last: ['Gruber', 'Huber', 'Steiner', 'Pichler', 'Moser', 'Hofer', 'Leitner', 'Egger'] },
  { country: 'Italy', city: 'Trieste', first: ['Marco', 'Giulia', 'Luca', 'Chiara', 'Matteo', 'Elena', 'Davide', 'Sofia'], last: ['Rossi', 'Bianchi', 'Ferrari', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Conti'] },
  { country: 'United Kingdom', city: 'Manchester', first: ['Oliver', 'Emma', 'James', 'Charlotte', 'Henry', 'Alice', 'George', 'Grace'], last: ['Taylor', 'Walker', 'Hughes', 'Clarke', 'Bennett', 'Foster', 'Hayes', 'Palmer'] },
  { country: 'Slovenia', city: 'Ljubljana', first: ['Jan', 'Eva', 'Matic', 'Nina', 'Rok', 'Maša', 'Žiga', 'Tjaša'], last: ['Zupan', 'Kralj', 'Potočnik', 'Vidmar', 'Kos', 'Golob', 'Mlakar', 'Hribar'] },
  { country: 'Czechia', city: 'Brno', first: ['Tomáš', 'Tereza', 'Jakub', 'Eliška', 'Ondřej', 'Klára', 'Vojtěch', 'Adéla'], last: ['Novotný', 'Svoboda', 'Dvořák', 'Černý', 'Procházka', 'Kučera', 'Veselý', 'Horák'] },
  { country: 'Poland', city: 'Kraków', first: ['Piotr', 'Zofia', 'Adam', 'Maja', 'Jan', 'Hanna', 'Michał', 'Julia'], last: ['Kowalski', 'Nowak', 'Wójcik', 'Lewandowski', 'Kamiński', 'Zieliński', 'Szymański', 'Dąbrowski'] },
  { country: 'France', city: 'Lyon', first: ['Pierre', 'Claire', 'Louis', 'Camille', 'Hugo', 'Manon', 'Jules', 'Inès'], last: ['Dubois', 'Moreau', 'Laurent', 'Girard', 'Lefèvre', 'Mercier', 'Fontaine', 'Roux'] },
  { country: 'Netherlands', city: 'Utrecht', first: ['Daan', 'Sanne', 'Bram', 'Lotte', 'Sem', 'Fleur', 'Thijs', 'Noor'], last: ['Jansen', 'de Vries', 'Bakker', 'Visser', 'Smit', 'Mulder', 'Bos', 'Dekker'] },
  { country: 'Hungary', city: 'Budapest', first: ['Bence', 'Réka', 'Ádám', 'Dóra', 'Máté', 'Lilla', 'Gergő', 'Zsófia'], last: ['Nagy', 'Tóth', 'Szabó', 'Varga', 'Kiss', 'Molnár', 'Farkas', 'Balogh'] },
]

export const CROATIAN_CITIES = ['Zagreb', 'Split', 'Rijeka', 'Osijek', 'Zadar', 'Pula', 'Varaždin', 'Dubrovnik', 'Šibenik', 'Karlovac', 'Rovinj', 'Samobor']

/** Supplier pool: name, what they deliver, city. Each company uses fifteen of them. */
export const SUPPLIER_POOL: [name: string, category: string, city: string][] = [
  ['Kava Uvoz Adria', 'coffee', 'Rijeka'],
  ['Mljekara Sava', 'dairy', 'Zagreb'],
  ['Pekara Zrno', 'bakery', 'Zagreb'],
  ['Voćar Dolac', 'fresh', 'Zagreb'],
  ['Zeleni Vrt', 'fresh', 'Split'],
  ['Pića Centar', 'drinks', 'Zagreb'],
  ['Led i Sokovi Jadran', 'drinks', 'Split'],
  ['Vinoteka Kamen', 'wine', 'Poreč'],
  ['Podrum Lovor', 'wine', 'Korčula'],
  ['Destilerija Bura', 'spirits', 'Zadar'],
  ['Žestoka Pića Trgovina', 'spirits', 'Zagreb'],
  ['Papir Pak', 'packaging', 'Varaždin'],
  ['Ambalaža Nova', 'packaging', 'Zagreb'],
  ['Čistoća Plus', 'cleaning', 'Zagreb'],
  ['Higijena Pro', 'cleaning', 'Split'],
  ['Suha Roba Mlinar', 'dry', 'Osijek'],
  ['Začini i Namirnice Istra', 'dry', 'Pula'],
  ['Mesnica Brdo', 'butcher', 'Zagreb'],
  ['Mesna Industrija Ravnica', 'butcher', 'Osijek'],
  ['Ribarnica Val', 'fish', 'Rijeka'],
  ['Plava Riba Kvarner', 'fish', 'Rovinj'],
  ['Tekstil Dalma', 'linen', 'Split'],
  ['Hotelska Oprema Mar', 'amenities', 'Split'],
  ['Kozmetika Lavanda', 'amenities', 'Zadar'],
  ['Tehno Servis Split', 'technical', 'Split'],
  ['Elektro Kvar', 'technical', 'Zagreb'],
  ['Scenska Oprema Zvuk', 'technical', 'Zagreb'],
  ['Ured Plus', 'office', 'Zagreb'],
]

/** The supplier behind the planted beef story (spec 7.4). */
export const BEEF_SUPPLIER = 'Mesnica Brdo'
export const BEEF_ITEM_KEYS = ['beef-tenderloin', 'beef-ribeye', 'beef-cheeks', 'minced-beef']

/* ---------- Team ---------- */

/** Head count and job titles per department, by industry. Scaled by the size of the unit. */
export const STAFFING: Record<SeedIndustry, Record<string, { count: number; titles: string[]; hourly: [number, number]; shift: [number, number][] }>> = {
  hotel: {
    Management: { count: 3, titles: ['Operations Manager', 'Rooms Division Manager', 'Assistant Manager'], hourly: [19, 28], shift: [[8, 16]] },
    'Front office': { count: 8, titles: ['Receptionist', 'Receptionist', 'Night auditor', 'Front office supervisor', 'Concierge'], hourly: [10, 14], shift: [[7, 15], [15, 23], [23, 31]] },
    Housekeeping: { count: 18, titles: ['Room attendant', 'Room attendant', 'Room attendant', 'Housekeeping supervisor', 'Laundry attendant'], hourly: [9, 12], shift: [[7, 15], [9, 17]] },
    Maintenance: { count: 5, titles: ['Maintenance technician', 'Electrician', 'Maintenance lead'], hourly: [12, 16], shift: [[7, 15], [14, 22]] },
    Sales: { count: 3, titles: ['Reservations agent', 'Sales manager'], hourly: [12, 18], shift: [[9, 17]] },
    Finance: { count: 3, titles: ['Accountant', 'Purchasing officer'], hourly: [13, 18], shift: [[8, 16]] },
    Security: { count: 4, titles: ['Security officer'], hourly: [10, 12], shift: [[7, 19], [19, 31]] },
  },
  cafe: {
    Management: { count: 1, titles: ['Shift lead'], hourly: [12, 15], shift: [[7, 15]] },
    Bar: { count: 8, titles: ['Barista', 'Barista', 'Senior barista'], hourly: [9, 12], shift: [[6.5, 14], [13.5, 21]] },
    Kitchen: { count: 3, titles: ['Kitchen assistant', 'Sandwich maker'], hourly: [9, 11], shift: [[6.5, 14.5]] },
  },
  restaurant: {
    Management: { count: 2, titles: ['Assistant Manager', 'Reservations coordinator'], hourly: [14, 19], shift: [[11, 19], [15, 23.5]] },
    Service: { count: 9, titles: ['Waiter', 'Waiter', 'Head waiter', 'Host', 'Runner'], hourly: [9, 13], shift: [[11, 16.5], [17, 23.5]] },
    Kitchen: { count: 9, titles: ['Line cook', 'Sous Chef', 'Chef de partie', 'Pastry cook', 'Kitchen porter'], hourly: [10, 16], shift: [[9, 16], [15, 23.5]] },
    Bar: { count: 3, titles: ['Bartender', 'Sommelier'], hourly: [10, 15], shift: [[11.5, 16.5], [17, 23.5]] },
  },
  nightclub: {
    Management: { count: 3, titles: ['Event Manager', 'Bar Manager', 'Marketing Manager'], hourly: [16, 24], shift: [[18, 30]] },
    Bar: { count: 16, titles: ['Bartender', 'Bartender', 'Barback', 'Head bartender', 'VIP host'], hourly: [10, 14], shift: [[19, 29.5]] },
    Door: { count: 5, titles: ['Host', 'Cashier', 'Cloakroom attendant'], hourly: [9, 12], shift: [[19.5, 28]] },
    Security: { count: 12, titles: ['Security officer', 'Security officer', 'Head of security'], hourly: [11, 15], shift: [[19, 29.5]] },
    Floor: { count: 6, titles: ['Floor staff', 'Glass collector', 'Cleaner'], hourly: [9, 11], shift: [[19.5, 29.5]] },
    Technical: { count: 4, titles: ['Sound engineer', 'Lighting technician', 'Stage hand'], hourly: [14, 20], shift: [[18, 29]] },
  },
}

/* ---------- Equipment ---------- */

/** name, category, location, count, and for cold storage the allowed range and how often it is checked. */
export const EQUIPMENT: Record<SeedIndustry, [name: string, category: string, location: string, count: number, monitored?: [minC: number, maxC: number, everyHours: number]][]> = {
  hotel: [
    ['Passenger lift', 'Lifts', 'Lobby', 2],
    ['Service lift', 'Lifts', 'Back of house', 1],
    ['Boiler', 'Heating and hot water', 'Plant room', 2],
    ['Heat pump', 'Heating and hot water', 'Roof', 2],
    ['Air handling unit', 'Ventilation', 'Roof', 3],
    ['Emergency generator', 'Electrical', 'Plant room', 1],
    ['Fire alarm panel', 'Fire safety', 'Front office', 1],
    ['Sprinkler pump', 'Fire safety', 'Plant room', 1],
    ['CCTV recorder', 'Security', 'Security room', 1],
    ['Door-lock encoder', 'Security', 'Front office', 2],
    ['Pool pump', 'Pool', 'Pool plant', 2],
    ['Pool dosing unit', 'Pool', 'Pool plant', 1],
    ['Washing machine 20 kg', 'Laundry', 'Laundry', 3],
    ['Tumble dryer', 'Laundry', 'Laundry', 2],
    ['Flatwork ironer', 'Laundry', 'Laundry', 1],
    ['Housekeeping trolley', 'Housekeeping', 'Floor stores', 8],
    ['Vacuum cleaner', 'Housekeeping', 'Floor stores', 8],
    ['Floor scrubber', 'Housekeeping', 'Back of house', 1],
    ['Luggage trolley', 'Front office', 'Lobby', 3],
    ['Water softener', 'Plumbing', 'Plant room', 1],
  ],
  cafe: [
    ['Espresso machine', 'Coffee equipment', 'Bar', 2],
    ['Coffee grinder', 'Coffee equipment', 'Bar', 3],
    ['Batch brewer', 'Coffee equipment', 'Bar', 1],
    ['Milk fridge', 'Refrigeration', 'Bar', 2, [1, 5, 4]],
    ['Display fridge', 'Refrigeration', 'Counter', 1, [1, 5, 4]],
    ['Stockroom fridge', 'Refrigeration', 'Stockroom', 1, [1, 5, 4]],
    ['Freezer', 'Refrigeration', 'Stockroom', 1, [-22, -18, 8]],
    ['Ice machine', 'Refrigeration', 'Bar', 1],
    ['Convection oven', 'Kitchen equipment', 'Kitchen', 1],
    ['Contact grill', 'Kitchen equipment', 'Kitchen', 1],
    ['Blender', 'Kitchen equipment', 'Bar', 2],
    ['Glass washer', 'Warewashing', 'Bar', 1],
    ['Dishwasher', 'Warewashing', 'Kitchen', 1],
    ['Water filter system', 'Plumbing', 'Bar', 1],
    ['Air conditioner', 'Ventilation', 'Guest area', 2],
    ['Water boiler', 'Coffee equipment', 'Bar', 1],
  ],
  restaurant: [
    ['Walk-in fridge', 'Refrigeration', 'Kitchen', 1, [0, 4, 4]],
    ['Fish fridge', 'Refrigeration', 'Kitchen', 1, [0, 2, 4]],
    ['Meat fridge', 'Refrigeration', 'Kitchen', 1, [0, 3, 4]],
    ['Walk-in freezer', 'Refrigeration', 'Kitchen', 1, [-22, -18, 8]],
    ['Line fridge', 'Refrigeration', 'Kitchen', 3, [1, 5, 4]],
    ['Pastry fridge', 'Refrigeration', 'Pastry', 1, [1, 5, 4]],
    ['Bar fridge', 'Refrigeration', 'Bar', 2, [2, 6, 8]],
    ['Wine fridge', 'Refrigeration', 'Cellar', 2, [10, 14, 24]],
    ['Blast chiller', 'Refrigeration', 'Kitchen', 1],
    ['Ice machine', 'Refrigeration', 'Bar', 1],
    ['Combi oven', 'Cooking', 'Kitchen', 2],
    ['Gas range', 'Cooking', 'Kitchen', 2],
    ['Charcoal grill', 'Cooking', 'Kitchen', 1],
    ['Deep fryer', 'Cooking', 'Kitchen', 2],
    ['Salamander', 'Cooking', 'Kitchen', 1],
    ['Pasta cooker', 'Cooking', 'Kitchen', 1],
    ['Extraction hood', 'Ventilation', 'Kitchen', 2],
    ['Pass-through dishwasher', 'Warewashing', 'Dish area', 1],
    ['Glass washer', 'Warewashing', 'Bar', 1],
    ['Vacuum packer', 'Preparation', 'Kitchen', 1],
    ['Meat slicer', 'Preparation', 'Kitchen', 1],
    ['Planetary mixer', 'Preparation', 'Pastry', 1],
    ['Espresso machine', 'Bar equipment', 'Bar', 1],
    ['Draught beer system', 'Bar equipment', 'Bar', 1],
    ['Air conditioner', 'Ventilation', 'Dining room', 3],
    ['Terrace heater', 'Heating', 'Terrace', 4],
    ['Grease trap', 'Plumbing', 'Kitchen', 1],
  ],
  nightclub: [
    ['Main PA amplifier rack', 'Sound', 'Main Floor', 2],
    ['Line array speaker', 'Sound', 'Main Floor', 6],
    ['Subwoofer', 'Sound', 'Main Floor', 4],
    ['DJ mixer', 'Sound', 'DJ booth', 2],
    ['Terrace speaker system', 'Sound', 'Terrace', 1],
    ['Moving head light', 'Lighting', 'Main Floor', 8],
    ['Lighting console', 'Lighting', 'DJ booth', 1],
    ['Laser projector', 'Lighting', 'Main Floor', 2],
    ['LED wall', 'Lighting', 'Main Floor', 1],
    ['Fog machine', 'Effects', 'Main Floor', 2],
    ['CO2 jet', 'Effects', 'Main Floor', 2],
    ['Bar fridge', 'Refrigeration', 'Bars', 6, [2, 6, 12]],
    ['Bottle cooler', 'Refrigeration', 'VIP Bar', 2, [2, 6, 12]],
    ['Ice machine', 'Refrigeration', 'Stockroom', 3],
    ['Keg cooler', 'Refrigeration', 'Stockroom', 1],
    ['Glass washer', 'Warewashing', 'Bars', 3],
    ['Air handling unit', 'Ventilation', 'Roof', 3],
    ['Ticket scanner', 'Door', 'Entrance', 4],
    ['People counter', 'Door', 'Entrance', 2],
    ['CCTV recorder', 'Security', 'Security room', 1],
    ['Fire alarm panel', 'Fire safety', 'Entrance', 1],
    ['Emergency lighting unit', 'Fire safety', 'Venue', 4],
    ['Emergency generator', 'Electrical', 'Plant room', 1],
  ],
}

export const FAULTS: Record<string, string[]> = {
  default: ['Makes an unusual noise', 'Does not start', 'Leaks', 'Trips the circuit breaker', 'Shows an error code', 'Runs but underperforms', 'Loose or damaged part'],
  Refrigeration: ['Not holding temperature', 'Door seal is worn', 'Ice build-up on the evaporator', 'Compressor runs constantly', 'Water under the unit'],
  Sound: ['Channel drops out', 'Distortion at high volume', 'Hum on the left side', 'Limiter triggers early'],
  Lighting: ['Fixture does not respond', 'Lamp is dim', 'Pan motor is stuck', 'Flickers at low intensity'],
  Lifts: ['Door closes slowly', 'Stops between floors', 'Call button does not light'],
  Laundry: ['Does not drain', 'Drum bearing is loud', 'Does not heat'],
}

export const ROOM_FAULTS = [
  'Air conditioning fault', 'Shower drains slowly', 'Bedside lamp does not work', 'Minibar is not cooling', 'Door lock battery low',
  'TV has no signal', 'Tap drips', 'Balcony door sticks', 'Safe does not open', 'Wall socket is loose', 'Hairdryer does not work',
  'Toilet keeps running', 'Curtain rail is off', 'Wi-Fi is weak in the room',
]

/* ---------- Checklists ---------- */

type ItemRow = string

/** "Section|Label|hint" for a tick; "Section|Label|hint|unit|min|max" for a measured step. Append "?" to the label for optional. */
export const CHECKLISTS: Record<SeedIndustry, { name: string; kind: 'opening' | 'closing' | 'food-safety' | 'venue-safety' | 'service'; items: ItemRow[] }[]> = {
  hotel: [
    { name: 'Front desk morning handover', kind: 'opening', items: ['Shift|Read the night audit notes', 'Shift|Count the float and note it in the log', 'Arrivals|Review arrivals and special requests', 'Arrivals|Check that VIP rooms are inspected', 'Lobby|Lobby, lifts and entrance are tidy', 'Systems|Key-card encoder works'] },
    { name: 'Night security round', kind: 'closing', items: ['Round|Fire exits are clear', 'Round|Pool area is locked', 'Round|Plant room is locked', 'Round|Car park barrier works', 'Log|Incidents are written up'] },
  ],
  cafe: [
    { name: 'Opening', kind: 'opening', items: ['Machines|Espresso machine is at pressure', 'Machines|Grinders are dialled in|Pull a test shot.', 'Machines|Milk fridge temperature||°C|1|5', 'Counter|Display is filled and labelled', 'Counter|Allergen list is at the counter', 'Front|Tables and floor are clean', 'Front|Doors are open and the sign is out'] },
    { name: 'Closing', kind: 'closing', items: ['Machines|Espresso machine is backflushed', 'Machines|Milk system is cleaned', 'Machines|Grinders are emptied', 'Stock|Bakery waste is recorded', 'Stock|Milk is counted and put away', 'Clean|Floor is mopped', 'Clean|Bins are emptied', 'Lock|Back door and stockroom are locked'] },
    { name: 'Fridge temperature check', kind: 'food-safety', items: ['Cold storage|Milk fridge||°C|1|5', 'Cold storage|Display fridge||°C|1|5', 'Cold storage|Stockroom fridge||°C|1|5', 'Cold storage|Freezer||°C|-22|-18', 'Probe|Probe thermometer wiped and stored'] },
  ],
  restaurant: [
    { name: 'Kitchen opening', kind: 'opening', items: ['Cold storage|Walk-in fridge||°C|0|4', 'Cold storage|Fish fridge||°C|0|2', 'Cold storage|Freezer||°C|-22|-18', 'Stations|Stations are set and labelled', 'Stations|Sanitiser buckets are fresh', 'Deliveries|Deliveries are checked against orders', 'Safety|Hand-wash stations are stocked'] },
    { name: 'Service briefing', kind: 'service', items: ['Briefing|Reservations and large parties reviewed', 'Briefing|Dishes that are off the menu announced', 'Briefing|Allergen notes for booked guests read out', 'Floor|Tables are laid and polished', 'Floor|Terrace heaters checked?'] },
    { name: 'Kitchen closing', kind: 'closing', items: ['Food|Leftovers are labelled and dated', 'Food|Waste is recorded', 'Clean|Line is degreased', 'Clean|Floors are scrubbed', 'Clean|Extraction filters are in the wash?', 'Cold storage|Walk-in fridge||°C|0|4', 'Lock|Gas is shut off'] },
    { name: 'Weekly deep clean', kind: 'food-safety', items: ['Kitchen|Walk-in fridge shelves washed', 'Kitchen|Behind the line cleaned', 'Kitchen|Drains flushed', 'Bar|Beer lines cleaned', 'Records|Cleaning record signed'] },
  ],
  nightclub: [
    { name: 'Venue opening', kind: 'opening', items: ['Safety|Fire exits are unlocked and clear', 'Safety|Emergency lighting test passed', 'Safety|First-aid kits are stocked', 'Door|Ticket scanners are charged', 'Door|Guest lists are loaded on the door devices', 'Bars|Bars are stocked to the event allocation', 'Bars|Ice wells are filled', 'Technical|Sound check done', 'Technical|Sound level at the limiter||dB|85|100'] },
    { name: 'Venue safety round', kind: 'venue-safety', items: ['Capacity|Head count against capacity noted', 'Round|Toilets are clean and stocked', 'Round|No blocked walkways', 'Round|Terrace barriers are in place', 'Security|Radio check with all positions'] },
    { name: 'Venue closing', kind: 'closing', items: ['Guests|Venue is empty', 'Bars|Closing stock is counted', 'Bars|Bars are cleaned and locked', 'Door|Lost property is logged', 'Security|Incidents are written up', 'Lock|Alarm is set'] },
  ],
}

/** Departure clean, as a room attendant works through it. The last section is counted, not ticked. */
export const DEPARTURE_CLEAN_ITEMS: ItemRow[] = [
  'Bedroom|Open windows and strip the bed',
  'Bedroom|Change bed linen',
  'Bedroom|Dust surfaces and vacuum the floor',
  'Bedroom|Check the minibar|Record anything used on the guest bill.',
  'Bedroom|Check lights, TV and air conditioning',
  'Bathroom|Clean and disinfect the bathroom',
  'Bathroom|Replace towels',
  'Bathroom|Restock amenities',
  'Finish|Check for lost property',
  'Finish|Leave a welcome note?',
]

/* ---------- Tasks, incidents, feedback, campaigns ---------- */

export const TASKS: Record<SeedIndustry, [title: string, department: string][]> = {
  hotel: [
    ['Call the lift contractor about the service visit', 'Maintenance'], ['Prepare the welcome amenities for tomorrow\'s VIP arrivals', 'Housekeeping'],
    ['Update the group booking rooming list', 'Front office'], ['Order replacement key cards', 'Front office'], ['Deep clean the corridor carpets on floor 2', 'Housekeeping'],
    ['Check the pool water log', 'Maintenance'], ['Confirm the airport transfers for Friday', 'Front office'], ['Reply to open guest reviews', 'Management'],
    ['Count the linen in the floor stores', 'Housekeeping'], ['Review overtime in housekeeping', 'Management'], ['Send the monthly tourist tax report', 'Finance'],
    ['Renew the fire extinguisher inspection', 'Security'], ['Brief the night shift on the late arrivals', 'Front office'], ['Rotate the mattresses on floor 4', 'Housekeeping'],
  ],
  cafe: [
    ['Dial in the new espresso batch', 'Bar'], ['Update the allergen list for the new muffin', 'Kitchen'], ['Order takeaway cups before the weekend', 'Management'],
    ['Descale the batch brewer', 'Bar'], ['Train the new barista on milk steaming', 'Bar'], ['Check best-before dates in the display fridge', 'Kitchen'],
    ['Print the new price labels', 'Management'], ['Clean the grinder burrs', 'Bar'], ['Count the retail shelf', 'Management'], ['Reply to the customer email about oat drink', 'Management'],
  ],
  restaurant: [
    ['Confirm Saturday\'s party of twelve', 'Service'], ['Print the new wine list', 'Bar'], ['Check the fish delivery against the order', 'Kitchen'],
    ['Update the allergen matrix for the new dessert', 'Kitchen'], ['Polish the cutlery for the terrace', 'Service'], ['Call the guest about the lost umbrella', 'Service'],
    ['Cost the seasonal menu', 'Kitchen'], ['Order terrace heater gas', 'Management'], ['Brief the team on the tasting menu', 'Management'], ['Clean the beer lines', 'Bar'],
    ['Sharpen the knives', 'Kitchen'], ['Review the no-show list with reservations', 'Management'],
  ],
  nightclub: [
    ['Confirm the performer\'s rider', 'Management'], ['Send the guest-list reminder to promoters', 'Door'], ['Order wristbands for Saturday', 'Door'],
    ['Check the limiter calibration certificate', 'Technical'], ['Brief security on the new terrace layout', 'Security'], ['Count the VIP bar after Friday', 'Bar'],
    ['Replace the fog fluid', 'Technical'], ['Update the VIP table map', 'Management'], ['Post the weekend line-up', 'Management'], ['Test the people counters', 'Door'],
    ['Restock the first-aid kits', 'Security'], ['Collect the cloakroom tickets from the printer', 'Door'],
  ],
}

/** category, restricted to security roles, zone hint, title, description. */
export const INCIDENTS: Record<SeedIndustry, [category: string, restricted: boolean, title: string, description: string][]> = {
  hotel: [
    ['Guest complaint', false, 'Noise from the room next door', 'A guest reported loud music after midnight. Reception called the room and the noise stopped.'],
    ['Accident', false, 'Guest slipped by the pool', 'A guest slipped on the wet tiles. First aid was given and no further help was needed.'],
    ['Property damage', false, 'Broken lamp in a room', 'Housekeeping found a broken bedside lamp at check-out.'],
    ['Guest complaint', false, 'Late room readiness', 'The room was not ready at the agreed early check-in time.'],
    ['Security', true, 'Unknown person on the staff corridor', 'Security escorted a non-guest out of the back-of-house corridor.'],
  ],
  cafe: [
    ['Guest complaint', false, 'Wrong milk in a drink', 'A customer ordered oat and received cow\'s milk. The drink was remade.'],
    ['Accident', false, 'Hot water spill behind the bar', 'A barista scalded a hand slightly. Cold water was applied and the shift continued.'],
    ['Property damage', false, 'Cracked display glass', 'The pastry display glass has a crack on the left side.'],
  ],
  restaurant: [
    ['Guest complaint', false, 'Long wait for main courses', 'A table of six waited forty minutes for mains during a full second seating.'],
    ['Allergen', false, 'Allergen question the team could not answer', 'A guest asked about celery in the soup and the waiter had to check with the kitchen twice.'],
    ['Accident', false, 'Cut finger in the kitchen', 'A cook cut a finger while slicing. The wound was dressed and logged.'],
    ['Property damage', false, 'Broken glasses on the terrace', 'A tray of glasses was dropped. The area was cleaned and no one was hurt.'],
  ],
  nightclub: [
    ['Ejection', true, 'Guest removed for aggressive behaviour', 'Two guests argued at the Main Bar. One was escorted out by security without injury.'],
    ['Medical', true, 'Guest felt unwell on the Main Floor', 'A guest fainted near the DJ booth. First aid was given and friends took the guest home.'],
    ['Theft', true, 'Phone reported stolen', 'A guest reported a phone missing from a VIP table. CCTV was reviewed.'],
    ['Refused entry', true, 'Entry refused at the door', 'A group was refused entry for intoxication. They left without incident.'],
    ['Property damage', false, 'Broken mirror in the toilets', 'A mirror in the ground-floor toilets was found cracked at closing.'],
    ['Medical', true, 'Minor cut from broken glass', 'A guest cut a hand on a broken glass on the Terrace. The wound was dressed.'],
  ],
}

export const HANDOVERS: Record<SeedIndustry, string[]> = {
  hotel: ['Two late arrivals after 23:00, keys are prepared.', 'Room 212 asked for a wake-up call at 06:30.', 'The airport transfer for the group leaves at 08:15.', 'Lift 2 was slow in the evening, maintenance is informed.', 'A guest left a charger at reception; it is in the lost-and-found drawer.'],
  cafe: ['Oat drink is running low, the delivery comes tomorrow morning.', 'The left grinder needs a new burr set soon.', 'Display fridge was restocked at 15:00.', 'A regular asked for decaf beans to buy; none on the shelf.'],
  restaurant: ['Table 4 is celebrating a birthday tonight, dessert candle is ready.', 'Sea bass is limited to twelve portions.', 'The terrace heaters are out of gas on the left side.', 'A guest with a nut allergy is booked at 20:00.', 'The second dishwasher cycle is slow, do not overload.'],
  nightclub: ['Terrace Bar ran out of crushed ice at 01:30, refill earlier next time.', 'Scanner 3 lost connection twice, it was restarted.', 'VIP table 7 extended their booking by an hour.', 'The cloakroom was full by midnight.', 'One fog machine is empty.'],
}

/** category, rating weight low to high, sample text. */
export const FEEDBACK: Record<SeedIndustry, { dimensions: string[]; good: [string, string][]; bad: [string, string][] }> = {
  hotel: {
    dimensions: ['Front office', 'Housekeeping', 'Breakfast', 'Rooms', 'Pool'],
    good: [['Staff', 'Reception was warm and quick at check-in.'], ['Cleanliness', 'The room was spotless every day.'], ['Location', 'Great spot by the sea, an easy walk to the old town.'], ['Breakfast', 'A generous breakfast with local produce.'], ['Comfort', 'Very comfortable bed and a quiet room.']],
    bad: [['Maintenance', 'The air conditioning in our room did not work properly.'], ['Cleanliness', 'The bathroom was not cleaned well on the second day.'], ['Noise', 'We could hear the corridor at night.'], ['Waiting time', 'We waited a long time for the room to be ready.'], ['Value', 'Parking was more expensive than expected.']],
  },
  cafe: {
    dimensions: ['Morning', 'Midday', 'Afternoon'],
    good: [['Coffee', 'The best flat white in the neighbourhood.'], ['Staff', 'The baristas remember my order.'], ['Food', 'Fresh pastries every morning.'], ['Atmosphere', 'A calm place to work for an hour.']],
    bad: [['Waiting time', 'The queue was long and slow at 08:30.'], ['Cleanliness', 'Tables were not wiped during the rush.'], ['Food', 'The toastie was lukewarm.'], ['Value', 'Prices went up again.']],
  },
  restaurant: {
    dimensions: ['Lunch', 'Dinner'],
    good: [['Food', 'The beef was cooked perfectly.'], ['Service', 'Attentive without hovering.'], ['Wine', 'A thoughtful list of local wines.'], ['Atmosphere', 'A lovely terrace on a warm evening.'], ['Food', 'The truffle pasta is worth the trip.']],
    bad: [['Waiting time', 'Forty minutes between starters and mains.'], ['Service', 'We had to ask twice for the bill.'], ['Food', 'The fish was a little dry.'], ['Noise', 'The dining room was very loud on Saturday.'], ['Value', 'Portions were small for the price.']],
  },
  nightclub: {
    dimensions: ['Door', 'Bar', 'Music', 'VIP'],
    good: [['Music', 'Great sound and a brilliant line-up.'], ['Staff', 'The door team was friendly and fast.'], ['VIP', 'Our table host looked after us all night.'], ['Atmosphere', 'The terrace is the best spot in town.']],
    bad: [['Waiting time', 'The queue at the Main Bar was too long after midnight.'], ['Door', 'We were on the guest list and still waited outside.'], ['Value', 'Drinks are expensive.'], ['Cloakroom', 'The cloakroom was full when we arrived.'], ['Noise', 'Too loud near the speakers on the Main Floor.']],
  },
}

/** name, type, channel, subject, message. */
export const CAMPAIGNS: Record<SeedIndustry, [name: string, type: string, channel: 'email' | 'sms', subject: string, message: string][]> = {
  hotel: [
    ['Winter weekend offer', 'Seasonal offer', 'email', 'A winter weekend by the sea', 'Stay two nights and the third is on us. Sea-view rooms are still available on selected weekends.'],
    ['Pre-arrival welcome', 'Pre-arrival', 'email', 'Your stay at Hotel Navela', 'We look forward to welcoming you. Tell us your arrival time and anything we can prepare.'],
    ['Returning guest thank-you', 'Retention', 'email', 'Thank you for coming back', 'As a returning guest you have a room upgrade waiting on your next direct booking.'],
    ['Post-stay review request', 'Feedback', 'email', 'How was your stay?', 'Two minutes of your time helps us improve. Tell us how we did.'],
    ['Spring early booking', 'Seasonal offer', 'email', 'Book spring early', 'Reserve before the end of the month and save on stays in April and May.'],
  ],
  cafe: [
    ['Morning regulars', 'Retention', 'sms', '', 'Your tenth coffee this month is on us. Show this message at the counter.'],
    ['New autumn drinks', 'Product launch', 'email', 'Cinnamon season is back', 'Three new drinks are on the board from Monday. Come and try the cinnamon latte.'],
    ['We miss you', 'Win-back', 'email', 'It has been a while', 'Come back this week for a pastry on the house with any coffee.'],
    ['Beans for home', 'Retail', 'email', 'Take the house blend home', 'Our house espresso is now on the shelf in 250 g bags.'],
    ['Birthday treat', 'Birthday', 'sms', '', 'Happy birthday from Mlin. A slice of cake is waiting for you this week.'],
  ],
  restaurant: [
    ['Truffle weeks', 'Seasonal menu', 'email', 'Truffle weeks begin', 'Fresh black truffle is on the menu for three weeks. Book your table.'],
    ['Midweek lunch', 'Offer', 'email', 'A quicker lunch', 'Two courses in forty-five minutes, Tuesday to Thursday.'],
    ['We miss you', 'Win-back', 'email', 'A table is waiting', 'It has been a while since your last visit. We would love to welcome you back.'],
    ['Wine dinner', 'Event', 'email', 'An evening with the winemaker', 'Five courses and five wines on the last Thursday of the month. Places are limited.'],
    ['Reservation reminder', 'Reminder', 'sms', '', 'We look forward to seeing you tomorrow. Reply to this message if your plans change.'],
    ['Birthday table', 'Birthday', 'email', 'Celebrate with us', 'Book your birthday dinner this month and dessert is on the house.'],
  ],
  nightclub: [
    ['Saturday line-up', 'Event announcement', 'email', 'This Saturday at Orbita', 'Doors at 20:00. Guest list is open until 22:00 on the day.'],
    ['Early-bird tickets', 'Ticket launch', 'sms', '', 'Early-bird tickets for next month are live. Limited allocation.'],
    ['VIP table offer', 'VIP', 'email', 'Tables for the weekend', 'A few tables on the Terrace are still free on Friday. Reply to reserve.'],
    ['Guest-list reminder', 'Reminder', 'sms', '', 'You are on the list tonight. Free entry before 23:00.'],
    ['We miss you', 'Win-back', 'email', 'Come back to the floor', 'It has been two months. Your name is on the list this Friday.'],
    ['Birthday list', 'Birthday', 'email', 'Bring your friends', 'Birthday this month? Bring ten friends on the list and the first round is arranged.'],
  ],
}

/* ---------- Nightclub events ---------- */

export const EVENT_SERIES: Record<number, { name: string; type: string; fill: [number, number] }> = {
  4: { name: 'Thursday Warm-Up', type: 'Student night', fill: [0.38, 0.52] },
  5: { name: 'Friday Pulse', type: 'House night', fill: [0.66, 0.82] },
  6: { name: 'Orbita Saturday', type: 'Headline night', fill: [0.86, 0.99] },
}
export const SPECIAL_EVENT = { name: 'Midweek Session', type: 'Special event', fill: [0.3, 0.4] as [number, number] }

export const PERFORMERS = [
  'DJ Vela', 'Luna Kolar', 'Marin B', 'Tihi Signal', 'Nora Ray', 'Otok Sound', 'Kiki Bass', 'Jug Collective', 'Sonar Twins', 'Mila Vox',
  'Bura Live', 'Deep Kvarner', 'Stella M', 'Neon Fjaka', 'Rhythm Depot', 'Ana Noir',
]

export const PROMOTER_NAMES = ['Ivo Tadić', 'Sara Galić', 'Bruno Jelić', 'Lea Brkić', 'Karlo Uzelac', 'Tena Mandić', 'Roko Klarić']

export const VIP_PACKAGES = [
  { id: 'silver', name: 'Silver', minimumSpend: 300, includes: 'Table for up to 6, one bottle with mixers', guests: 6 },
  { id: 'gold', name: 'Gold', minimumSpend: 600, includes: 'Table for up to 8, two bottles with mixers, table host', guests: 8 },
  { id: 'platinum', name: 'Platinum', minimumSpend: 1200, includes: 'Stage-side table for up to 10, champagne on arrival, dedicated host', guests: 10 },
]

export const TICKET_TIERS = [
  { id: 'early-bird', name: 'Early bird', price: 8, share: 0.22 },
  { id: 'regular', name: 'Regular', price: 12, share: 0.48 },
  { id: 'door', name: 'Door', price: 15, share: 0.25 },
  { id: 'vip-ticket', name: 'VIP ticket', price: 30, share: 0.05 },
]

export const EVENT_BUDGET = [
  ['Performers', 0.34], ['Marketing', 0.12], ['Security', 0.16], ['Staff', 0.22], ['Production', 0.1], ['Licences and fees', 0.06],
] as const

/* ---------- Hotel ---------- */

export const RATE_PLANS = [
  { id: 'flexible', name: 'Flexible rate', includes: 'Breakfast, free cancellation until 2 days before arrival', adjustPct: 0 },
  { id: 'non-refundable', name: 'Non-refundable', includes: 'Breakfast, paid in advance', adjustPct: -12 },
  { id: 'half-board', name: 'Half board', includes: 'Breakfast and dinner at Navela Terrace', adjustPct: 22 },
  { id: 'corporate', name: 'Corporate', includes: 'Breakfast, late check-out when available', adjustPct: -8 },
]

/** Booking source and its share. */
export const HOTEL_CHANNELS: [string, number][] = [
  ['Direct website', 0.31], ['Online travel agency', 0.34], ['Phone and email', 0.12], ['Corporate', 0.1], ['Travel agency', 0.09], ['Walk-in', 0.04],
]

export const HOTEL_REQUESTS = ['Quiet room, away from the lift', 'Late arrival after 22:00', 'Extra pillow', 'Baby cot', 'Feather-free bedding', 'High floor', 'Twin beds', 'Early check-in if possible', 'Airport transfer', 'Anniversary: something small in the room']

export const MINIBAR_CHARGES: [string, number][] = [['Minibar: cola', 3.5], ['Minibar: beer', 4.5], ['Minibar: white wine', 9], ['Minibar: nuts', 4], ['Minibar: chocolate bar', 3.5], ['Minibar: sparkling wine', 11]]

export const LOST_PROPERTY = ['Phone charger', 'Reading glasses', 'Child\'s soft toy', 'Silver bracelet', 'Paperback book', 'Swimsuit', 'Travel adapter', 'Sunglasses', 'Wristwatch', 'Scarf']

/* ---------- Restaurant ---------- */

export const RESERVATION_NOTES = ['Birthday', 'Anniversary', 'Window table if possible', 'High chair needed', 'Business dinner', 'Terrace if the weather allows', 'Coming from the theatre, may be late', 'Quiet corner']

export const DIETARY_NOTES = ['Nut allergy', 'Coeliac: strictly gluten-free', 'Lactose intolerant', 'Vegetarian', 'Shellfish allergy', 'Vegan', 'No pork', 'Egg allergy']

export const KITCHEN_STATIONS = ['Hot line', 'Grill', 'Cold kitchen', 'Pastry']

export const PREP_ITEMS: [station: string, name: string, unit: string, qty: [number, number], recipe?: string][] = [
  ['Hot line', 'Demi-glace', 'L', [2, 4], 'demi-glace'],
  ['Hot line', 'Tomato sauce', 'L', [3, 6], 'tomato-sauce'],
  ['Hot line', 'Beef ragù', 'kg', [2, 4], 'beef-ragu'],
  ['Hot line', 'Blanched Swiss chard', 'kg', [3, 5]],
  ['Hot line', 'Risotto base', 'kg', [2, 4]],
  ['Grill', 'Portion beef tenderloin', 'pcs', [12, 24]],
  ['Grill', 'Clean and portion sea bass', 'pcs', [10, 20]],
  ['Grill', 'Tenderise octopus', 'kg', [3, 6]],
  ['Grill', 'Marinate lamb racks', 'pcs', [6, 12]],
  ['Cold kitchen', 'Wash and spin salad leaves', 'kg', [3, 6]],
  ['Cold kitchen', 'Slice prosciutto', 'kg', [1, 2]],
  ['Cold kitchen', 'Roast beetroot', 'kg', [2, 4]],
  ['Cold kitchen', 'Dice beef for tartare', 'kg', [1, 2]],
  ['Pastry', 'Fresh pasta dough', 'kg', [2, 5], 'fresh-pasta-dough'],
  ['Pastry', 'Panna cotta', 'pcs', [12, 24]],
  ['Pastry', 'Fondant batter', 'pcs', [12, 20]],
  ['Pastry', 'Tiramisu trays', 'pcs', [1, 3]],
]

export const CLEANING_SCHEDULE: [area: string, task: string, frequency: 'daily' | 'weekly' | 'monthly'][] = [
  ['Kitchen', 'Sanitise work surfaces', 'daily'], ['Kitchen', 'Scrub the floor and drains', 'daily'], ['Kitchen', 'Empty and wash bins', 'daily'],
  ['Kitchen', 'Clean the extraction filters', 'weekly'], ['Kitchen', 'Wash walk-in fridge shelves', 'weekly'], ['Kitchen', 'Defrost and clean the freezer', 'monthly'],
  ['Bar', 'Clean the beer lines', 'weekly'], ['Bar', 'Descale the coffee machine', 'monthly'], ['Dining room', 'Polish glasses and cutlery', 'daily'],
  ['Dining room', 'Deep clean upholstery', 'monthly'], ['Toilets', 'Clean and restock', 'daily'], ['Stores', 'Check dates and rotate stock', 'weekly'],
]
