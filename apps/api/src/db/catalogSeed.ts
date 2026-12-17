import type {
  OrderRecord,
  ProductRecord,
  ReviewRecord,
  SellerRecord,
  SkuRecord,
  UserRecord,
  WarehouseRecord,
} from './store.js';

export interface SupportTicketRecord {
  id: string;
  userId: string;
  userEmail: string;
  orderId?: string;
  subject: string;
  category: 'delivery' | 'billing' | 'warranty' | 'seller_dispute' | 'account';
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'resolved';
  message: string;
  resolutionNote?: string;
  assignedTo?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExtendedSeedBundle {
  users: UserRecord[];
  sellers: SellerRecord[];
  warehouses: WarehouseRecord[];
  products: ProductRecord[];
  skus: SkuRecord[];
  balances: Array<{ skuId: string; warehouseId: string; onHand: number }>;
  reviews: ReviewRecord[];
  orders: OrderRecord[];
  supportTickets: SupportTicketRecord[];
}

export function buildCatalogSeed(now: string, defaultPwHash: string): ExtendedSeedBundle {
  const users: UserRecord[] = [
    { id: 'usr-seller-3', email: 'seller.kinetix@marketsphere.test', passwordHash: defaultPwHash, fullName: 'Devon Brooks (Kinetix)', role: 'seller', isActive: true, createdAt: now },
    { id: 'usr-seller-4', email: 'seller.verve@marketsphere.test', passwordHash: defaultPwHash, fullName: 'Sora Takahashi (Verve)', role: 'seller', isActive: true, createdAt: now },
    { id: 'usr-seller-5', email: 'seller.nova@marketsphere.test', passwordHash: defaultPwHash, fullName: 'Liam Patel (Nova Craft)', role: 'seller', isActive: true, createdAt: now },
  ];

  const sellers: SellerRecord[] = [
    {
      id: 'sel-kinetix-3',
      ownerUserId: 'usr-seller-3',
      storeName: 'Kinetix Smart Living',
      legalName: 'Kinetix Connected Home Inc.',
      taxId: 'TAX-KINETIX-003',
      supportEmail: 'help@kinetixliving.test',
      status: 'approved',
      commissionBps: 1100,
      createdAt: now,
    },
    {
      id: 'sel-verve-4',
      ownerUserId: 'usr-seller-4',
      storeName: 'Verve Studio Optics',
      legalName: 'Verve Imaging Systems LLC',
      taxId: 'TAX-VERVE-004',
      supportEmail: 'studio@verveoptics.test',
      status: 'approved',
      commissionBps: 1250,
      createdAt: now,
    },
    {
      id: 'sel-nova-5',
      ownerUserId: 'usr-seller-5',
      storeName: 'Nova Craft Studio',
      legalName: 'Nova Craft Hardware Ltd.',
      taxId: 'TAX-NOVA-005',
      supportEmail: 'hello@novacraft.test',
      status: 'pending',
      commissionBps: 1200,
      createdAt: now,
    },
  ];

  const warehouses: WarehouseRecord[] = [
    { id: 'wh-central-1', sellerId: 'sel-kinetix-3', code: 'WH-US-CENTRAL-1', name: 'Austin Smart Fulfillment', region: 'us-central', isActive: true },
    { id: 'wh-optics-1', sellerId: 'sel-verve-4', code: 'WH-US-NW-1', name: 'Seattle Optics Vault', region: 'us-west', isActive: true },
  ];

  const specs: Array<{
    id: string;
    sellerId: string;
    whId: string;
    title: string;
    slug: string;
    description: string;
    category: string;
    brand: string;
    badge?: string;
    imageUrl: string;
    attributes: Record<string, string | number | boolean>;
    skus: Array<{ id: string; skuCode: string; title: string; priceCents: number; onHand: number }>;
  }> = [
    // --- ELECTRONICS (6) ---
    {
      id: 'prd-keyb-1',
      sellerId: 'sel-apex-1',
      whId: 'wh-east-1',
      title: 'Apex Tactile 75 Mechanical Keyboard',
      slug: 'apex-tactile-75-keyboard',
      description: 'Hot-swappable aluminum 75% mechanical keyboard with gasket mount, PBT keycaps, and USB-C/Bluetooth dual connectivity.',
      category: 'Electronics',
      brand: 'Apex Gear',
      badge: 'Best Seller',
      imageUrl: '/products/prd-keyb-1.svg',
      attributes: { layout: '75%', wireless: true, switchType: 'Tactile Brown' },
      skus: [
        { id: 'sku-keyb-blk', skuCode: 'APX-KB75-BLK', title: 'Charcoal Black / Tactile', priceCents: 14900, onHand: 25 },
        { id: 'sku-keyb-slv', skuCode: 'APX-KB75-SLV', title: 'Silver Frost / Linear', priceCents: 15900, onHand: 12 },
      ],
    },
    {
      id: 'prd-mouse-5',
      sellerId: 'sel-apex-1',
      whId: 'wh-east-1',
      title: 'Apex Aero 8K Wireless Pro Mouse',
      slug: 'apex-aero-8k-mouse',
      description: '49g magnesium-shell wireless mouse with 8000Hz polling dongle, optical switches, and 90-hour USB-C battery.',
      category: 'Electronics',
      brand: 'Apex Gear',
      badge: 'New Arrival',
      imageUrl: '/products/prd-mouse-5.svg',
      attributes: { weightGrams: 49, pollingHz: 8000, sensor: 'PAW3950' },
      skus: [
        { id: 'sku-mouse-obs', skuCode: 'APX-MS8K-OBS', title: 'Obsidian Magnesium', priceCents: 12900, onHand: 22 },
        { id: 'sku-mouse-wht', skuCode: 'APX-MS8K-WHT', title: 'Glacier White', priceCents: 12900, onHand: 16 },
      ],
    },
    {
      id: 'prd-dock-6',
      sellerId: 'sel-apex-1',
      whId: 'wh-east-1',
      title: 'Apex Thunderbolt 5 Pro Dock (14-in-1)',
      slug: 'apex-thunderbolt-5-dock',
      description: '120Gbps Thunderbolt 5 workstation hub delivering 140W host charging, dual 6K display output, and 2.5GbE Ethernet.',
      category: 'Electronics',
      brand: 'Apex Gear',
      badge: "Editor's Pick",
      imageUrl: '/products/prd-dock-6.svg',
      attributes: { ports: 14, powerDeliveryW: 140, ethernetGbps: 2.5 },
      skus: [{ id: 'sku-dock-tb5', skuCode: 'APX-TB5-14', title: 'Space Gray Anodized', priceCents: 28900, onHand: 14 }],
    },
    {
      id: 'prd-gan-7',
      sellerId: 'sel-apex-1',
      whId: 'wh-east-1',
      title: 'Apex GaN 160W 4-Port Fast Charger',
      slug: 'apex-gan-160w-charger',
      description: 'Compact GaN III travel power brick with 3x USB-C PD 3.1 ports and 1x USB-A port with active thermal monitoring.',
      category: 'Electronics',
      brand: 'Apex Gear',
      imageUrl: '/products/prd-gan-7.svg',
      attributes: { wattage: 160, ports: 4, foldablePlug: true },
      skus: [{ id: 'sku-gan-160', skuCode: 'APX-GAN-160', title: 'Graphite Matte', priceCents: 8900, onHand: 40 }],
    },
    {
      id: 'prd-ssd-8',
      sellerId: 'sel-apex-1',
      whId: 'wh-east-1',
      title: 'Apex Vault NVMe 2TB Rugged SSD',
      slug: 'apex-vault-nvme-2tb',
      description: 'IP67 water-resistant aluminum portable NVMe SSD achieving 3,800MB/s over USB4 for 4K ProRes video workflows.',
      category: 'Electronics',
      brand: 'Apex Gear',
      imageUrl: '/products/prd-ssd-8.svg',
      attributes: { capacityTB: 2, readSpeedMBs: 3800, ipRating: 'IP67' },
      skus: [{ id: 'sku-ssd-2tb', skuCode: 'APX-SSD-2TB', title: '2TB Matte Slate', priceCents: 19900, onHand: 19 }],
    },
    {
      id: 'prd-pad-9',
      sellerId: 'sel-apex-1',
      whId: 'wh-east-1',
      title: 'Apex MagCharge Qi2 3-in-1 Stand',
      slug: 'apex-magcharge-qi2-stand',
      description: 'Weighted CNC aluminum magnetic wireless charging stand for phone, watch, and earbuds with 15W certified Qi2 output.',
      category: 'Electronics',
      brand: 'Apex Gear',
      imageUrl: '/products/prd-pad-9.svg',
      attributes: { qi2Certified: true, maxWatts: 15, foldFlat: true },
      skus: [{ id: 'sku-qi2-blk', skuCode: 'APX-QI2-BLK', title: 'Anodized Charcoal', priceCents: 10900, onHand: 28 }],
    },

    // --- AUDIO (6) ---
    {
      id: 'prd-anc-3',
      sellerId: 'sel-lumen-2',
      whId: 'wh-west-1',
      title: 'Lumen Studio ANC Wireless Headphones',
      slug: 'lumen-studio-anc-headphones',
      description: '40mm planar-inspired drivers with hybrid active noise cancellation, 45-hour battery, and multipoint Bluetooth 5.4.',
      category: 'Audio',
      brand: 'Lumen Audio',
      badge: 'Best Seller',
      imageUrl: '/products/cat-audio.jpg',
      attributes: { batteryHours: 45, anc: true, bluetooth: '5.4' },
      skus: [{ id: 'sku-anc-obs', skuCode: 'LMN-ANC-OBS', title: 'Obsidian Matte', priceCents: 24900, onHand: 18 }],
    },
    {
      id: 'prd-dac-4',
      sellerId: 'sel-lumen-2',
      whId: 'wh-west-1',
      title: 'Lumen Reference USB-C DAC Amplifier',
      slug: 'lumen-reference-dac-amp',
      description: 'Limited-run balanced desktop and portable DAC/Amp with dual ESS Sabre chips. Last unit in current batch.',
      category: 'Audio',
      brand: 'Lumen Audio',
      badge: 'Limited Run',
      imageUrl: '/products/prd-dac-4.svg',
      attributes: { balancedOutput: '4.4mm', limitedBatch: true },
      skus: [{ id: 'sku-dac-ltd', skuCode: 'LMN-DAC-LTD', title: 'Titanium Limited (1 left)', priceCents: 29900, onHand: 1 }],
    },
    {
      id: 'prd-iem-10',
      sellerId: 'sel-lumen-2',
      whId: 'wh-west-1',
      title: 'Lumen Pulse Pro Hybrid IEM Earbuds',
      slug: 'lumen-pulse-hybrid-iem',
      description: 'Dual dynamic + balanced armature monitors with spatial audio transparency and lossless aptX Adaptive support.',
      category: 'Audio',
      brand: 'Lumen Audio',
      badge: 'New Arrival',
      imageUrl: '/products/prd-iem-10.svg',
      attributes: { drivers: '1DD + 2BA', waterResistance: 'IPX5', batteryHours: 32 },
      skus: [
        { id: 'sku-iem-slv', skuCode: 'LMN-IEM-SLV', title: 'Brushed Silver', priceCents: 17900, onHand: 27 },
        { id: 'sku-iem-blk', skuCode: 'LMN-IEM-BLK', title: 'Stealth Black', priceCents: 17900, onHand: 15 },
      ],
    },
    {
      id: 'prd-mic-11',
      sellerId: 'sel-lumen-2',
      whId: 'wh-west-1',
      title: 'Lumen Cast USB/XLR Dynamic Microphone',
      slug: 'lumen-cast-dynamic-mic',
      description: 'Broadcast-grade cardioid dynamic mic with built-in 24-bit/96kHz preamp, tap-to-mute ring, and shock mount.',
      category: 'Audio',
      brand: 'Lumen Audio',
      badge: "Editor's Pick",
      imageUrl: '/products/prd-mic-11.svg',
      attributes: { pattern: 'Cardioid', dualInterface: 'USB-C + XLR', sampleRate: '96kHz' },
      skus: [{ id: 'sku-mic-blk', skuCode: 'LMN-MIC-BLK', title: 'Matte Studio Black', priceCents: 16900, onHand: 21 }],
    },
    {
      id: 'prd-spk-12',
      sellerId: 'sel-lumen-2',
      whId: 'wh-west-1',
      title: 'Lumen Monitor Pair Nearfield Speakers',
      slug: 'lumen-monitor-nearfield-pair',
      description: 'Active bookshelf studio monitors with kevlar woofers, ribbon tweeters, and optical/USB-C/TRS inputs.',
      category: 'Audio',
      brand: 'Lumen Audio',
      imageUrl: '/products/prd-spk-12.svg',
      attributes: { totalWatts: 120, ribbonTweeter: true, finish: 'Walnut & Matte Black' },
      skus: [{ id: 'sku-spk-wal', skuCode: 'LMN-SPK-WAL', title: 'Walnut Pair (120W)', priceCents: 34900, onHand: 9 }],
    },
    {
      id: 'prd-turn-13',
      sellerId: 'sel-lumen-2',
      whId: 'wh-west-1',
      title: 'Lumen Belt-Drive Hi-Fi Turntable',
      slug: 'lumen-hifi-turntable',
      description: 'Precision die-cast aluminum platter turntable with carbon-fiber tonearm, Ortofon stylus, and built-in phono stage.',
      category: 'Audio',
      brand: 'Lumen Audio',
      imageUrl: '/products/prd-turn-13.svg',
      attributes: { speeds: '33/45 RPM', phonoPreamp: true, bluetoothOut: true },
      skus: [{ id: 'sku-turn-oak', skuCode: 'LMN-TRN-OAK', title: 'Smoked Oak Plinth', priceCents: 39900, onHand: 7 }],
    },

    // --- ACCESSORIES (5) ---
    {
      id: 'prd-pack-2',
      sellerId: 'sel-apex-1',
      whId: 'wh-east-1',
      title: 'Apex Nomad 28L Commuter Backpack',
      slug: 'apex-nomad-28l-backpack',
      description: 'Weather-resistant recycled ballistic nylon backpack with padded 16-inch laptop sleeve and quick-access travel pocket.',
      category: 'Accessories',
      brand: 'Apex Gear',
      badge: 'Best Seller',
      imageUrl: '/products/cat-accessories.jpg',
      attributes: { capacityLiters: 28, waterResistant: true, laptopFitInches: 16 },
      skus: [{ id: 'sku-pack-olv', skuCode: 'APX-BP28-OLV', title: 'Olive Slate 28L', priceCents: 11900, onHand: 30 }],
    },
    {
      id: 'prd-sling-14',
      sellerId: 'sel-apex-1',
      whId: 'wh-east-1',
      title: 'Apex Transit 7L Tech Crossbody Sling',
      slug: 'apex-transit-7l-sling',
      description: 'Cordura X-Pac daily carry sling with Fidlock magnetic buckle, accordion organizer, and RFID passport pocket.',
      category: 'Accessories',
      brand: 'Apex Gear',
      imageUrl: '/products/prd-sling-14.svg',
      attributes: { capacityLiters: 7, fabric: 'X-Pac VX21', magneticBuckle: true },
      skus: [{ id: 'sku-sling-blk', skuCode: 'APX-SL7-BLK', title: 'Stealth X-Pac Black', priceCents: 7900, onHand: 34 }],
    },
    {
      id: 'prd-sleeve-15',
      sellerId: 'sel-apex-1',
      whId: 'wh-east-1',
      title: 'Apex Felt & Leather 16" Laptop Sleeve',
      slug: 'apex-felt-laptop-sleeve',
      description: 'Merino wool felt sleeve reinforced with full-grain vegetable-tanned leather trim and hidden AirTag pocket.',
      category: 'Accessories',
      brand: 'Apex Gear',
      imageUrl: '/products/prd-sleeve-15.svg',
      attributes: { fitsInches: 16, material: 'Merino Felt + Leather' },
      skus: [{ id: 'sku-slv-gry', skuCode: 'APX-LS16-GRY', title: 'Heather Charcoal / Tan', priceCents: 5900, onHand: 45 }],
    },
    {
      id: 'prd-kit-16',
      sellerId: 'sel-apex-1',
      whId: 'wh-east-1',
      title: 'Apex Cable & Charger Origami Organizer',
      slug: 'apex-cable-origami-pouch',
      description: 'Lay-flat magnetic tech pouch keeping GaN chargers, SSDs, SD cards, and braided USB-C cables neatly separated.',
      category: 'Accessories',
      brand: 'Apex Gear',
      imageUrl: '/products/prd-kit-16.svg',
      attributes: { pockets: 12, weatherproofZip: true },
      skus: [{ id: 'sku-kit-nvy', skuCode: 'APX-ORG-NVY', title: 'Deep Navy', priceCents: 4500, onHand: 52 }],
    },
    {
      id: 'prd-flask-17',
      sellerId: 'sel-kinetix-3',
      whId: 'wh-central-1',
      title: 'Kinetix Ember 20oz Vacuum Smart Bottle',
      slug: 'kinetix-smart-insulated-bottle',
      description: 'Double-wall titanium-lined thermal bottle with subtle OLED cap temperature display and hydration reminder glow.',
      category: 'Accessories',
      brand: 'Kinetix',
      imageUrl: '/products/prd-flask-17.svg',
      attributes: { capacityOz: 20, coldHours: 24, hotHours: 12 },
      skus: [{ id: 'sku-flk-slt', skuCode: 'KNX-BTL-SLT', title: 'Slate Matte 20oz', priceCents: 4900, onHand: 38 }],
    },

    // --- SMART HOME (5) ---
    {
      id: 'prd-hub-18',
      sellerId: 'sel-kinetix-3',
      whId: 'wh-central-1',
      title: 'Kinetix Atmos Matter Air Quality Hub',
      slug: 'kinetix-atmos-air-hub',
      description: 'Thread border router and Matter controller monitoring CO2, PM2.5, VOCs, temperature, and humidity on an e-ink display.',
      category: 'Smart Home',
      brand: 'Kinetix',
      badge: "Editor's Pick",
      imageUrl: '/products/cat-smarthome.jpg',
      attributes: { matterEnabled: true, threadRouter: true, sensors: 'CO2/PM2.5/VOC' },
      skus: [{ id: 'sku-hub-wht', skuCode: 'KNX-ATM-WHT', title: 'Ceramic White', priceCents: 14900, onHand: 20 }],
    },
    {
      id: 'prd-therm-19',
      sellerId: 'sel-kinetix-3',
      whId: 'wh-central-1',
      title: 'Kinetix Halo Dial Smart Thermostat',
      slug: 'kinetix-halo-thermostat',
      description: 'Brushed aluminum rotary smart thermostat with room occupancy radar, HomeKit/Matter support, and energy reports.',
      category: 'Smart Home',
      brand: 'Kinetix',
      imageUrl: '/products/prd-therm-19.svg',
      attributes: { matterEnabled: true, radarPresence: true, finish: 'Brushed Aluminum' },
      skus: [{ id: 'sku-thm-alu', skuCode: 'KNX-THM-ALU', title: 'Brushed Silver', priceCents: 18900, onHand: 17 }],
    },
    {
      id: 'prd-lock-20',
      sellerId: 'sel-kinetix-3',
      whId: 'wh-central-1',
      title: 'Kinetix Sentry Ultra UWB Smart Lock',
      slug: 'kinetix-sentry-smart-lock',
      description: 'ANSI Grade 1 deadbolt with NFC tap, capacitive fingerprint sensor, Matter over Thread, and auto-unlock.',
      category: 'Smart Home',
      brand: 'Kinetix',
      badge: 'New Arrival',
      imageUrl: '/products/prd-lock-20.svg',
      attributes: { fingerprint: true, nfc: true, batteryMonths: 12 },
      skus: [{ id: 'sku-lck-blk', skuCode: 'KNX-LCK-BLK', title: 'Matte Satin Black', priceCents: 24900, onHand: 13 }],
    },
    {
      id: 'prd-strip-21',
      sellerId: 'sel-kinetix-3',
      whId: 'wh-central-1',
      title: 'Kinetix Spectrum Ambient Light Strip 3m',
      slug: 'kinetix-spectrum-light-strip',
      description: 'High-CRI addressable COB LED diffuser strip for desks and shelving with Matter local control and zero visible hotspots.',
      category: 'Smart Home',
      brand: 'Kinetix',
      imageUrl: '/products/prd-strip-21.svg',
      attributes: { lengthMeters: 3, cri: 95, matterEnabled: true },
      skus: [{ id: 'sku-led-3m', skuCode: 'KNX-LED-3M', title: '3m Diffused Kit', priceCents: 6900, onHand: 35 }],
    },
    {
      id: 'prd-purif-22',
      sellerId: 'sel-kinetix-3',
      whId: 'wh-central-1',
      title: 'Kinetix PureFlow H13 Silent Air Purifier',
      slug: 'kinetix-pureflow-air-purifier',
      description: 'Whisper-quiet 21dB HEPA H13 purifier covering 500 sq ft with laser particle auto-speed and washable pre-filter.',
      category: 'Smart Home',
      brand: 'Kinetix',
      imageUrl: '/products/prd-purif-22.svg',
      attributes: { coverageSqFt: 500, hepaGrade: 'H13', minDb: 21 },
      skus: [{ id: 'sku-pur-wht', skuCode: 'KNX-PUR-WHT', title: 'Matte Chalk', priceCents: 21900, onHand: 11 }],
    },

    // --- PHOTOGRAPHY (5) ---
    {
      id: 'prd-lens-23',
      sellerId: 'sel-verve-4',
      whId: 'wh-optics-1',
      title: 'Verve 35mm f/1.4 Prime Cinema Lens',
      slug: 'verve-35mm-f14-prime-lens',
      description: 'Weather-sealed full-frame prime lens with de-clickable aperture ring, linear STM focus, and nano-coated glass.',
      category: 'Photography',
      brand: 'Verve Optics',
      badge: 'Best Seller',
      imageUrl: '/products/cat-photography.jpg',
      attributes: { focalLength: '35mm', maxAperture: 'f/1.4', mount: 'E / RF / Z' },
      skus: [
        { id: 'sku-lns-emnt', skuCode: 'VRV-35F14-E', title: 'Sony E-Mount', priceCents: 54900, onHand: 8 },
        { id: 'sku-lns-zmnt', skuCode: 'VRV-35F14-Z', title: 'Nikon Z-Mount', priceCents: 54900, onHand: 6 },
      ],
    },
    {
      id: 'prd-tripod-24',
      sellerId: 'sel-verve-4',
      whId: 'wh-optics-1',
      title: 'Verve Carbon Travel Pro Tripod',
      slug: 'verve-carbon-travel-tripod',
      description: 'Ultra-compact 10-layer carbon fiber tripod folding to bottle diameter with Arca-Swiss fluid ball head.',
      category: 'Photography',
      brand: 'Verve Optics',
      imageUrl: '/products/prd-tripod-24.svg',
      attributes: { weightKg: 1.18, maxLoadKg: 10, material: 'Carbon Fiber' },
      skus: [{ id: 'sku-trp-crb', skuCode: 'VRV-TRP-CRB', title: 'Matte Weave Carbon', priceCents: 27900, onHand: 15 }],
    },
    {
      id: 'prd-camlight-25',
      sellerId: 'sel-verve-4',
      whId: 'wh-optics-1',
      title: 'Verve Pocket Bi-Color RGBWW Video Light',
      slug: 'verve-pocket-rgbww-light',
      description: 'CNC aluminum magnetic key light (2500K–9000K, TLCI 98) with OLED readout and 180-minute USB-C battery.',
      category: 'Photography',
      brand: 'Verve Optics',
      imageUrl: '/products/prd-camlight-25.svg',
      attributes: { cri: 98, kelvinRange: '2500K-9000K', magneticMount: true },
      skus: [{ id: 'sku-vlt-blk', skuCode: 'VRV-RGB-01', title: 'Anodized Black', priceCents: 9900, onHand: 29 }],
    },
    {
      id: 'prd-nd-26',
      sellerId: 'sel-verve-4',
      whId: 'wh-optics-1',
      title: 'Verve Magnetic Variable ND2-32 Filter Kit',
      slug: 'verve-magnetic-vnd-filter',
      description: 'Zero color-cast Schott optical glass VND filter with hard stops and magnetic lens cap.',
      category: 'Photography',
      brand: 'Verve Optics',
      imageUrl: '/products/prd-nd-26.svg',
      attributes: { stops: '1-5 Stops', threadMm: 67, magnetic: true },
      skus: [{ id: 'sku-vnd-67', skuCode: 'VRV-VND-67', title: '67mm Magnetic Kit', priceCents: 11900, onHand: 24 }],
    },
    {
      id: 'prd-gimbal-27',
      sellerId: 'sel-verve-4',
      whId: 'wh-optics-1',
      title: 'Verve Axis 3-Axis Mirrorless Gimbal',
      slug: 'verve-axis-mirrorless-gimbal',
      description: '3.2kg payload motorized camera stabilizer with quick vertical switch, LiDAR focus port, and carbon handle.',
      category: 'Photography',
      brand: 'Verve Optics',
      badge: 'New Arrival',
      imageUrl: '/products/prd-gimbal-27.svg',
      attributes: { payloadKg: 3.2, batteryHours: 12, quickVertical: true },
      skus: [{ id: 'sku-gmb-pro', skuCode: 'VRV-GMB-PRO', title: 'Pro Carbon Combo', priceCents: 38900, onHand: 10 }],
    },

    // --- WORKSPACE (5) ---
    {
      id: 'prd-bar-28',
      sellerId: 'sel-kinetix-3',
      whId: 'wh-central-1',
      title: 'Kinetix HaloBar Asymmetric Monitor Light',
      slug: 'kinetix-halobar-monitor-light',
      description: 'Glare-free asymmetric desk illumination with wireless brushed brass rotary puck and auto-dimming ambient sensor.',
      category: 'Workspace',
      brand: 'Kinetix',
      badge: 'Best Seller',
      imageUrl: '/products/cat-workspace.jpg',
      attributes: { asymmetricOptics: true, cri: 97, wirelessPuck: true },
      skus: [{ id: 'sku-bar-blk', skuCode: 'KNX-BAR-BLK', title: 'Matte Black + Puck', priceCents: 11900, onHand: 26 }],
    },
    {
      id: 'prd-stand-29',
      sellerId: 'sel-apex-1',
      whId: 'wh-east-1',
      title: 'Apex CNC Aluminum Laptop Riser Stand',
      slug: 'apex-cnc-laptop-stand',
      description: 'Bead-blasted 6061 aluminum ergonomic riser raising laptops 6 inches with silicone grip pads and cable pass-through.',
      category: 'Workspace',
      brand: 'Apex Gear',
      imageUrl: '/products/prd-stand-29.svg',
      attributes: { material: '6061 Aluminum', maxLaptopInches: 17 },
      skus: [{ id: 'sku-std-slv', skuCode: 'APX-STD-SLV', title: 'Silver Anodized', priceCents: 6900, onHand: 33 }],
    },
    {
      id: 'prd-mat-30',
      sellerId: 'sel-apex-1',
      whId: 'wh-east-1',
      title: 'Apex Merino Wool & Cork Desk Mat (XL)',
      slug: 'apex-merino-desk-mat-xl',
      description: '900x400mm acoustic-dampening desk mat crafted from 3mm compressed merino felt over natural Portuguese cork.',
      category: 'Workspace',
      brand: 'Apex Gear',
      imageUrl: '/products/prd-mat-30.svg',
      attributes: { sizeMm: '900x400', thicknessMm: 3 },
      skus: [{ id: 'sku-mat-chr', skuCode: 'APX-MAT-CHR', title: 'Charcoal XL', priceCents: 4900, onHand: 42 }],
    },
    {
      id: 'prd-arm-31',
      sellerId: 'sel-kinetix-3',
      whId: 'wh-central-1',
      title: 'Kinetix Pneumatic Gas-Spring Monitor Arm',
      slug: 'kinetix-gas-spring-monitor-arm',
      description: 'Heavy-duty VESA desk arm supporting ultrawide monitors up to 49 inches / 18kg with hidden USB-C base passthrough.',
      category: 'Workspace',
      brand: 'Kinetix',
      imageUrl: '/products/prd-arm-31.svg',
      attributes: { maxMonitorInches: 49, maxWeightKg: 18, vesa: '75x75 / 100x100' },
      skus: [{ id: 'sku-arm-blk', skuCode: 'KNX-ARM-BLK', title: 'Matte Black Heavy-Duty', priceCents: 15900, onHand: 16 }],
    },
    {
      id: 'prd-cam-32',
      sellerId: 'sel-verve-4',
      whId: 'wh-optics-1',
      title: 'Verve StudioCam 4K HDR Sony STARVIS Webcam',
      slug: 'verve-studiocam-4k-webcam',
      description: 'Large 1/1.2" sensor 4K30 / 1080p60 webcam with glass f/1.8 lens, magnetic privacy shutter, and dual beam mics.',
      category: 'Workspace',
      brand: 'Verve Optics',
      badge: "Editor's Pick",
      imageUrl: '/products/prd-cam-32.svg',
      attributes: { resolution: '4K30 HDR', sensorSize: '1/1.2"', privacyShutter: true },
      skus: [{ id: 'sku-cam-4k', skuCode: 'VRV-CAM-4K', title: 'Graphite Aluminum', priceCents: 19900, onHand: 19 }],
    },
  ];

  const products: ProductRecord[] = [];
  const skus: SkuRecord[] = [];
  const balances: Array<{ skuId: string; warehouseId: string; onHand: number }> = [];

  for (const spec of specs) {
    products.push({
      id: spec.id,
      sellerId: spec.sellerId,
      title: spec.title,
      slug: spec.slug,
      description: spec.description,
      category: spec.category,
      brand: spec.brand,
      imageUrl: spec.imageUrl,
      badge: spec.badge,
      attributes: spec.attributes,
      isPublished: true,
      createdAt: now,
    });
    for (const sku of spec.skus) {
      skus.push({
        id: sku.id,
        productId: spec.id,
        sellerId: spec.sellerId,
        skuCode: sku.skuCode,
        title: sku.title,
        priceCents: sku.priceCents,
        currency: 'USD',
        isActive: true,
      });
      balances.push({
        skuId: sku.id,
        warehouseId: spec.whId,
        onHand: sku.onHand,
      });
    }
  }

  const reviews: ReviewRecord[] = [
    { id: 'prd-keyb-1:usr-buyer-1', productId: 'prd-keyb-1', customerId: 'usr-buyer-1', rating: 5, title: 'Crisp gasket feel and rock-solid aluminum body', comment: 'Typing all day on the Charcoal Tactile edition feels effortless. Bluetooth switches cleanly between Mac and Linux.', createdAt: now },
    { id: 'prd-keyb-1:usr-buyer-2', productId: 'prd-keyb-1', customerId: 'usr-buyer-2', rating: 5, title: 'Best 75% board at this price', comment: 'PBT keycaps have zero shine after weeks of coding and the stabilizer tuning is spot-on.', createdAt: now },
    { id: 'prd-anc-3:usr-buyer-1', productId: 'prd-anc-3', customerId: 'usr-buyer-1', rating: 5, title: 'Blocks airplane cabin noise completely', comment: '45-hour battery is real and multipoint switching between laptop and phone never drops.', createdAt: now },
    { id: 'prd-pack-2:usr-buyer-2', productId: 'prd-pack-2', customerId: 'usr-buyer-2', rating: 4, title: 'Weatherproof and thoughtfully organized', comment: 'Survived heavy rain on my commute with a dry 16-inch workstation inside.', createdAt: now },
    { id: 'prd-lens-23:usr-buyer-1', productId: 'prd-lens-23', customerId: 'usr-buyer-1', rating: 5, title: 'Razor sharp wide open at f/1.4', comment: 'Zero noticeable breathing when pulling focus and gorgeous micro-contrast.', createdAt: now },
    { id: 'prd-bar-28:usr-buyer-2', productId: 'prd-bar-28', customerId: 'usr-buyer-2', rating: 5, title: 'No monitor glare, lovely brass dial', comment: 'Lights up my entire desk surface evenly late at night without washing out OLED blacks.', createdAt: now },
    { id: 'prd-hub-18:usr-buyer-1', productId: 'prd-hub-18', customerId: 'usr-buyer-1', rating: 4, title: 'Reliable Matter border router', comment: 'CO2 alerts helped me fix studio ventilation and the e-ink screen is super legible.', createdAt: now },
    { id: 'prd-mouse-5:usr-buyer-2', productId: 'prd-mouse-5', customerId: 'usr-buyer-2', rating: 5, title: 'Featherweight magnesium build', comment: 'Zero flex despite 49g weight and crisp optical clicks.', createdAt: now },
    { id: 'prd-dock-6:usr-buyer-1', productId: 'prd-dock-6', customerId: 'usr-buyer-1', rating: 5, title: 'True single-cable workstation setup', comment: 'Drives dual 6K monitors and charges my laptop at 140W without breaking a sweat.', createdAt: now },
    { id: 'prd-cam-32:usr-buyer-2', productId: 'prd-cam-32', customerId: 'usr-buyer-2', rating: 5, title: 'Looks like a mirrorless camera on calls', comment: 'Huge difference in low-light rooms compared to built-in laptop webcams.', createdAt: now },
  ];

  // Historical delivered/confirmed orders (no active reservations, no returns) so Seller Analytics & Order Tracking start populated
  const orders: OrderRecord[] = [
    {
      id: 'ord-demo-1001',
      customerId: 'usr-buyer-1',
      status: 'delivered',
      subtotalCents: 26800,
      discountCents: 2680,
      taxCents: 1930,
      shippingCents: 0,
      totalCents: 26050,
      currency: 'USD',
      discountCode: 'WELCOME10',
      shippingAddress: { line1: '420 Congress Ave', city: 'Austin', state: 'TX', postalCode: '78701', country: 'US' },
      idempotencyKey: 'seed-ord-1001',
      items: [
        { id: 'oi-seed-1', orderId: 'ord-demo-1001', skuId: 'sku-keyb-blk', sellerId: 'sel-apex-1', warehouseId: 'wh-east-1', quantity: 1, unitPriceCents: 14900, lineTotalCents: 14900, commissionCents: 1788, fulfillmentStatus: 'delivered' },
        { id: 'oi-seed-2', orderId: 'ord-demo-1001', skuId: 'sku-pack-olv', sellerId: 'sel-apex-1', warehouseId: 'wh-east-1', quantity: 1, unitPriceCents: 11900, lineTotalCents: 11900, commissionCents: 1428, fulfillmentStatus: 'delivered' },
      ],
      createdAt: new Date(Date.now() - 4 * 86400_000).toISOString(),
      updatedAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
    },
    {
      id: 'ord-demo-1002',
      customerId: 'usr-buyer-2',
      status: 'confirmed',
      subtotalCents: 24900,
      discountCents: 0,
      taxCents: 1992,
      shippingCents: 0,
      totalCents: 26892,
      currency: 'USD',
      shippingAddress: { line1: '850 Market St', city: 'San Francisco', state: 'CA', postalCode: '94102', country: 'US' },
      idempotencyKey: 'seed-ord-1002',
      items: [
        { id: 'oi-seed-3', orderId: 'ord-demo-1002', skuId: 'sku-anc-obs', sellerId: 'sel-lumen-2', warehouseId: 'wh-west-1', quantity: 1, unitPriceCents: 24900, lineTotalCents: 24900, commissionCents: 2490, fulfillmentStatus: 'pending' },
      ],
      createdAt: new Date(Date.now() - 1 * 86400_000).toISOString(),
      updatedAt: new Date(Date.now() - 1 * 86400_000).toISOString(),
    },
  ];

  const supportTickets: SupportTicketRecord[] = [
    {
      id: 'tkt-9001',
      userId: 'usr-buyer-1',
      userEmail: 'buyer.alex@marketsphere.test',
      orderId: 'ord-demo-1001',
      subject: 'Request VAT invoice PDF for keyboard order',
      category: 'billing',
      priority: 'low',
      status: 'open',
      message: 'Please attach a downloadable tax invoice for order ord-demo-1001 for expense reimbursement.',
      createdAt: new Date(Date.now() - 6 * 3600_000).toISOString(),
      updatedAt: new Date(Date.now() - 6 * 3600_000).toISOString(),
    },
    {
      id: 'tkt-9002',
      userId: 'usr-buyer-2',
      userEmail: 'buyer.priya@marketsphere.test',
      orderId: 'ord-demo-1002',
      subject: 'Confirm signature requirement on ANC headphones delivery',
      category: 'delivery',
      priority: 'medium',
      status: 'in_progress',
      message: 'Can the carrier leave parcel with building concierge if I am in meetings?',
      createdAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
      updatedAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
    },
    {
      id: 'tkt-9003',
      userId: 'usr-seller-5',
      userEmail: 'seller.nova@marketsphere.test',
      subject: 'Pending seller onboarding verification follow-up',
      category: 'seller_dispute',
      priority: 'high',
      status: 'open',
      message: 'Nova Craft Studio uploaded TAX-NOVA-005 documentation and awaits admin onboarding approval.',
      createdAt: new Date(Date.now() - 1 * 3600_000).toISOString(),
      updatedAt: new Date(Date.now() - 1 * 3600_000).toISOString(),
    },
  ];

  return { users, sellers, warehouses, products, skus, balances, reviews, orders, supportTickets };
}
