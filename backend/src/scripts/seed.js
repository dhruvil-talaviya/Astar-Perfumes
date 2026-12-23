import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../../.env') });

import {
  AdminUser,
  Brand,
  Category,
  Coupon,
  Inventory,
  Product,
  ProductVariant,
  PurchaseItem,
  PurchaseOrder,
  Setting,
  StockMovement,
  Supplier,
  TaxSetting,
  User
} from '../models/index.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/astar_perfumes';

export async function seedDatabase() {
  const shouldDisconnect = mongoose.connection.readyState === 0;
  if (shouldDisconnect) {
    await mongoose.connect(MONGODB_URI);
  }

  const adminPasswordHash = await User.hashPassword('Admin@Astar2026');
  const customerPasswordHash = await User.hashPassword('Customer@2026');

  // Separate Admin account (AdminUser collection — never linked to customer User collection)
  const admin = await AdminUser.findOneAndUpdate(
    { email: 'admin@astarperfumes.com' },
    {
      staffCode: 'ASTAR-001',
      name: 'Aarav Mehta (Admin)',
      email: 'admin@astarperfumes.com',
      phone: '9820011223',
      passwordHash: adminPasswordHash,
      role: 'admin',
      isActive: true
    },
    { upsert: true, new: true }
  );

  // Clean up any legacy admin rows from User collection so customer & admin stay 100% separate
  await User.deleteMany({ role: { $ne: 'customer' } });

  await User.findOneAndUpdate(
    { email: 'customer@astarperfumes.com' },
    {
      name: 'Ananya Sharma',
      email: 'customer@astarperfumes.com',
      phone: '9876543210',
      passwordHash: customerPasswordHash,
      role: 'customer',
      isEmailVerified: true,
      isActive: true
    },
    { upsert: true, new: true }
  );

  const categoryData = [
    { name: 'Eau de Parfum', slug: 'eau-de-parfum', description: 'Long-lasting 15–20% concentration fragrances', displayOrder: 1 },
    { name: 'Extrait & Attar', slug: 'extrait-attar', description: 'Pure high-oil extracts with intense projection', displayOrder: 2 },
    { name: 'Discovery & Travel', slug: 'discovery-travel', description: '30ml pocket editions and travel sprays', displayOrder: 3 },
    { name: 'Luxury Gift Sets', slug: 'luxury-gift-sets', description: 'Curated signature bottles for gifting', displayOrder: 4 }
  ];
  const categories = {};
  for (const c of categoryData) {
    categories[c.slug] = await Category.findOneAndUpdate({ slug: c.slug }, c, { upsert: true, new: true });
  }

  const brandData = [
    {
      name: 'DADA Perfumes',
      slug: 'dada-perfumes',
      tagline: 'Contemporary Indian Artisanal Extrait & Eau de Parfum',
      description:
        'DADA Perfumes crafts bold, high-oil fragrances tailored for Indian weather and evening longevity. Sourced directly from DADA Perfumes authorized distributors.',
      logoUrl: '/images/brands/dada.svg',
      countryOfOrigin: 'India',
      foundedYear: 2021,
      isFeatured: true,
      displayOrder: 1
    },
    {
      name: 'Maison Lumière',
      slug: 'maison-lumiere',
      tagline: 'Parisian Botanical & Amber Accords',
      description: 'Refined floral and amber compositions bottled in Grasse, curated by Astar Perfumes.',
      logoUrl: '/images/brands/lumiere.svg',
      countryOfOrigin: 'France',
      foundedYear: 2018,
      isFeatured: true,
      displayOrder: 2
    },
    {
      name: 'Al Haramain Oud',
      slug: 'al-haramain-oud',
      tagline: 'Royal Middle Eastern Oud & Saffron',
      description: 'Authentic aged agarwood, smoked saffron, and resinous amber blends from UAE.',
      logoUrl: '/images/brands/oud.svg',
      countryOfOrigin: 'UAE',
      foundedYear: 1970,
      isFeatured: true,
      displayOrder: 3
    },
    {
      name: 'Vento Milano',
      slug: 'vento-milano',
      tagline: 'Crisp Mediterranean Citrus & Marine Notes',
      description: 'Sunlit Calabrian bergamot, neroli, and coastal cedarwood formulations.',
      logoUrl: '/images/brands/vento.svg',
      countryOfOrigin: 'Italy',
      foundedYear: 2015,
      isFeatured: true,
      displayOrder: 4
    }
  ];

  const brands = {};
  for (const b of brandData) {
    brands[b.slug] = await Brand.findOneAndUpdate({ slug: b.slug }, b, { upsert: true, new: true });
  }

  const dadaSupplier = await Supplier.findOneAndUpdate(
    { companyName: 'DADA Fragrance Distribution LLP' },
    {
      name: 'Vikram Desai',
      companyName: 'DADA Fragrance Distribution LLP',
      contactPerson: 'Vikram Desai',
      phone: '9820123456',
      email: 'orders@dadadistributors.in',
      gstin: '27AABCD1234E1Z9',
      address: { line1: 'Unit 14, Zaveri Trade Park', city: 'Mumbai', state: 'Maharashtra', pincode: '400003', country: 'India' },
      paymentTerms: 'Net 15',
      brandsSupplied: [brands['dada-perfumes']._id],
      status: 'active'
    },
    { upsert: true, new: true }
  );

  await Supplier.findOneAndUpdate(
    { companyName: 'Prestige Scent Imports Pvt. Ltd.' },
    {
      name: 'Neha Malhotra',
      companyName: 'Prestige Scent Imports Pvt. Ltd.',
      contactPerson: 'Neha Malhotra',
      phone: '9811223344',
      email: 'supply@prestigescent.in',
      gstin: '07AABCP9988K1Z2',
      address: { line1: 'Plot 42, Okhla Phase III', city: 'New Delhi', state: 'Delhi', pincode: '110020', country: 'India' },
      paymentTerms: 'Net 30',
      brandsSupplied: [brands['maison-lumiere']._id, brands['al-haramain-oud']._id, brands['vento-milano']._id],
      status: 'active'
    },
    { upsert: true, new: true }
  );

  const catalog = [
    {
      name: 'DADA Noir Reserve Eau de Parfum',
      slug: 'dada-noir-reserve-edp',
      brand: brands['dada-perfumes']._id,
      category: categories['eau-de-parfum']._id,
      gender: 'men',
      fragranceFamily: 'Woody',
      concentration: 'Eau de Parfum',
      shortDescription: 'Smoky Calabrian bergamot layered over charred cedarwood and black amber.',
      description:
        'DADA Noir Reserve is an assertive modern woody-spicy fragrance designed for evening wear and enduring presence. Crafted with 20% aromatic oil concentration for up to 10 hours on skin.',
      topNotes: ['Calabrian Bergamot', 'Black Pepper', 'Cardamom'],
      heartNotes: ['Tuscan Leather', 'Vetiver', 'Smoked Incense'],
      baseNotes: ['Charred Cedarwood', 'Black Amber', 'Patchouli'],
      images: [{ url: '/images/perfumes/dada-noir.svg', alt: 'DADA Noir Reserve EDP' }],
      countryOfOrigin: 'India',
      manufacturerDetails: 'DADA Perfumes Studio, Mumbai, India',
      ingredients: 'Alcohol Denat., Parfum (Fragrance), Aqua, Limonene, Linalool, Coumarin.',
      longevity: '10–12 Hours',
      sillage: 'Strong',
      occasion: ['Evening', 'Formal', 'Date Night'],
      isBestSeller: true,
      isFeatured: true,
      variants: [
        { sizeLabel: '30ml', sizeMl: 30, sku: 'DADA-NOIR-30', purchasePrice: 150, sellingPrice: 299, mrp: 399, stockQuantity: 45, weightGrams: 180 },
        { sizeLabel: '50ml', sizeMl: 50, sku: 'DADA-NOIR-50', purchasePrice: 220, sellingPrice: 449, mrp: 599, stockQuantity: 32, weightGrams: 260 },
        { sizeLabel: '100ml', sizeMl: 100, sku: 'DADA-NOIR-100', purchasePrice: 350, sellingPrice: 699, mrp: 999, stockQuantity: 28, weightGrams: 420 },
        { sizeLabel: '200ml', sizeMl: 200, sku: 'DADA-NOIR-200', purchasePrice: 590, sellingPrice: 1199, mrp: 1599, stockQuantity: 12, weightGrams: 680 }
      ]
    },
    {
      name: 'DADA Velvet Saffron Extrait',
      slug: 'dada-velvet-saffron-extrait',
      brand: brands['dada-perfumes']._id,
      category: categories['extrait-attar']._id,
      gender: 'unisex',
      fragranceFamily: 'Oriental',
      concentration: 'Extrait de Parfum',
      shortDescription: 'Kashmiri saffron threads, warm praline, and creamy sandalwood.',
      description:
        'An opulent unisex extrait blending Kashmiri saffron with golden amber and Mysore sandalwood. Smooth, enveloping, and effortlessly magnetic.',
      topNotes: ['Kashmiri Saffron', 'Bitter Almond', 'Pink Pepper'],
      heartNotes: ['Jasmine Sambac', 'Rose Damascena', 'Praline'],
      baseNotes: ['Mysore Sandalwood', 'Golden Amber', 'White Musk'],
      images: [{ url: '/images/perfumes/dada-saffron.svg', alt: 'DADA Velvet Saffron Extrait' }],
      countryOfOrigin: 'India',
      manufacturerDetails: 'DADA Perfumes Studio, Mumbai, India',
      ingredients: 'Alcohol Denat., Parfum, Aqua, Benzyl Salicylate, Eugenol.',
      longevity: '12+ Hours',
      sillage: 'Enormous',
      occasion: ['Festive', 'Wedding', 'Evening'],
      isBestSeller: true,
      isNewArrival: true,
      isFeatured: true,
      variants: [
        { sizeLabel: '30ml', sizeMl: 30, sku: 'DADA-SAFF-30', purchasePrice: 165, sellingPrice: 349, mrp: 449, stockQuantity: 38, weightGrams: 185 },
        { sizeLabel: '50ml', sizeMl: 50, sku: 'DADA-SAFF-50', purchasePrice: 250, sellingPrice: 529, mrp: 699, stockQuantity: 24, weightGrams: 265 },
        { sizeLabel: '100ml', sizeMl: 100, sku: 'DADA-SAFF-100', purchasePrice: 390, sellingPrice: 799, mrp: 1099, stockQuantity: 19, weightGrams: 430 }
      ]
    },
    {
      name: 'DADA Aqua Blanc Eau de Parfum',
      slug: 'dada-aqua-blanc-edp',
      brand: brands['dada-perfumes']._id,
      category: categories['discovery-travel']._id,
      gender: 'unisex',
      fragranceFamily: 'Aquatic',
      concentration: 'Eau de Parfum',
      shortDescription: 'Crisp sea salt, neroli blossom, and sun-bleached driftwood.',
      description:
        'A luminous daytime fragrance built for humid summers and office elegance. Sparkling citrus opens into clean mineral marine accords.',
      topNotes: ['Sea Salt', 'Sicilian Lemon', 'Grapefruit'],
      heartNotes: ['Neroli Blossom', 'Sage', 'Green Tea'],
      baseNotes: ['Driftwood', 'Ambroxan', 'Clean Musk'],
      images: [{ url: '/images/perfumes/dada-aqua.svg', alt: 'DADA Aqua Blanc EDP' }],
      countryOfOrigin: 'India',
      manufacturerDetails: 'DADA Perfumes Studio, Mumbai, India',
      ingredients: 'Alcohol Denat., Parfum, Aqua, Citral, Limonene.',
      longevity: '7–9 Hours',
      sillage: 'Moderate',
      occasion: ['Daily Wear', 'Office', 'Summer'],
      isNewArrival: true,
      variants: [
        { sizeLabel: '30ml', sizeMl: 30, sku: 'DADA-AQUA-30', purchasePrice: 140, sellingPrice: 279, mrp: 379, stockQuantity: 50, weightGrams: 180 },
        { sizeLabel: '50ml', sizeMl: 50, sku: 'DADA-AQUA-50', purchasePrice: 210, sellingPrice: 419, mrp: 549, stockQuantity: 36, weightGrams: 260 },
        { sizeLabel: '100ml', sizeMl: 100, sku: 'DADA-AQUA-100', purchasePrice: 330, sellingPrice: 649, mrp: 899, stockQuantity: 22, weightGrams: 420 }
      ]
    },
    {
      name: 'Maison Lumière Rose d’Or',
      slug: 'maison-lumiere-rose-dor',
      brand: brands['maison-lumiere']._id,
      category: categories['eau-de-parfum']._id,
      gender: 'women',
      fragranceFamily: 'Floral',
      concentration: 'Eau de Parfum',
      shortDescription: 'Grasse centifolia rose wrapped in candied pear and cashmere vanilla.',
      description:
        'Feminine, luminous, and timeless. Rose d’Or balances dewy petals with creamy Madagascar vanilla and white cedar.',
      topNotes: ['Williams Pear', 'Mandarin', 'Lychee'],
      heartNotes: ['Centifolia Rose', 'Peony', 'Magnolia'],
      baseNotes: ['Madagascar Vanilla', 'Cashmere Wood', 'White Musk'],
      images: [{ url: '/images/perfumes/rose-dor.svg', alt: 'Maison Lumière Rose d’Or' }],
      countryOfOrigin: 'France',
      manufacturerDetails: 'Maison Lumière Parfums, Grasse, France',
      ingredients: 'Alcohol Denat., Parfum, Aqua, Geraniol, Citronellol.',
      longevity: '8–10 Hours',
      sillage: 'Moderate to Strong',
      occasion: ['Brunch', 'Wedding', 'Signature'],
      isBestSeller: true,
      isFeatured: true,
      variants: [
        { sizeLabel: '30ml', sizeMl: 30, sku: 'ML-ROSE-30', purchasePrice: 850, sellingPrice: 1599, mrp: 1999, stockQuantity: 18, weightGrams: 190 },
        { sizeLabel: '50ml', sizeMl: 50, sku: 'ML-ROSE-50', purchasePrice: 1250, sellingPrice: 2399, mrp: 2999, stockQuantity: 14, weightGrams: 270 },
        { sizeLabel: '100ml', sizeMl: 100, sku: 'ML-ROSE-100', purchasePrice: 1950, sellingPrice: 3699, mrp: 4499, stockQuantity: 9, weightGrams: 440 }
      ]
    },
    {
      name: 'Maison Lumière Iris Velours',
      slug: 'maison-lumiere-iris-velours',
      brand: brands['maison-lumiere']._id,
      category: categories['eau-de-parfum']._id,
      gender: 'women',
      fragranceFamily: 'Gourmand',
      concentration: 'Eau de Parfum',
      shortDescription: 'Powdery Florentine iris, roasted tonka bean, and warm suede.',
      description: 'Soft powdery elegance meets dark roasted tonka and velvet iris butter.',
      topNotes: ['Violet Leaf', 'Bergamot'],
      heartNotes: ['Florentine Iris', 'Heliotrope', 'Orange Blossom'],
      baseNotes: ['Tonka Bean', 'Suede', 'Benzoin'],
      images: [{ url: '/images/perfumes/iris-velours.svg', alt: 'Maison Lumière Iris Velours' }],
      countryOfOrigin: 'France',
      manufacturerDetails: 'Maison Lumière Parfums, Grasse, France',
      ingredients: 'Alcohol Denat., Parfum, Aqua, Alpha-Isomethyl Ionone.',
      longevity: '9–11 Hours',
      sillage: 'Moderate',
      occasion: ['Evening', 'Cocktail'],
      isNewArrival: true,
      variants: [
        { sizeLabel: '50ml', sizeMl: 50, sku: 'ML-IRIS-50', purchasePrice: 1300, sellingPrice: 2499, mrp: 3099, stockQuantity: 12, weightGrams: 270 },
        { sizeLabel: '100ml', sizeMl: 100, sku: 'ML-IRIS-100', purchasePrice: 2050, sellingPrice: 3899, mrp: 4699, stockQuantity: 7, weightGrams: 440 }
      ]
    },
    {
      name: 'Al Haramain Royal Oud Sultan',
      slug: 'al-haramain-royal-oud-sultan',
      brand: brands['al-haramain-oud']._id,
      category: categories['extrait-attar']._id,
      gender: 'men',
      fragranceFamily: 'Oud',
      concentration: 'Parfum',
      shortDescription: 'Aged Cambodian oud, smoked labdanum, and royal ambergris.',
      description: 'Deep, regal, and unforgettable. Crafted for collectors who revere authentic Middle Eastern oud.',
      topNotes: ['Nutmeg', 'Saffron', 'Black Cardamom'],
      heartNotes: ['Cambodian Oud', 'Damask Rose', 'Labdanum'],
      baseNotes: ['Ambergris', 'Guaiac Wood', 'Dark Musk'],
      images: [{ url: '/images/perfumes/royal-oud.svg', alt: 'Al Haramain Royal Oud Sultan' }],
      countryOfOrigin: 'UAE',
      manufacturerDetails: 'Al Haramain Perfumes LLC, Dubai, UAE',
      ingredients: 'Alcohol Denat., Parfum, Aqua, Agarwood Extract.',
      longevity: '14+ Hours',
      sillage: 'Heavy',
      occasion: ['Formal', 'Festive', 'Winter'],
      isBestSeller: true,
      isFeatured: true,
      variants: [
        { sizeLabel: '50ml', sizeMl: 50, sku: 'AH-OUD-50', purchasePrice: 1450, sellingPrice: 2799, mrp: 3499, stockQuantity: 15, weightGrams: 300 },
        { sizeLabel: '100ml', sizeMl: 100, sku: 'AH-OUD-100', purchasePrice: 2300, sellingPrice: 4399, mrp: 5499, stockQuantity: 10, weightGrams: 480 },
        { sizeLabel: '200ml', sizeMl: 200, sku: 'AH-OUD-200', purchasePrice: 3800, sellingPrice: 7299, mrp: 8999, stockQuantity: 4, weightGrams: 750 }
      ]
    },
    {
      name: 'Vento Milano Bergamotto Sole',
      slug: 'vento-milano-bergamotto-sole',
      brand: brands['vento-milano']._id,
      category: categories['eau-de-parfum']._id,
      gender: 'unisex',
      fragranceFamily: 'Citrus',
      concentration: 'Eau de Parfum',
      shortDescription: 'Zesty Amalfi bergamot, crushed basil, and crisp white vetiver.',
      description: 'An uplifting Italian citrus-aromatic scent capturing coastal mornings on the Amalfi terrace.',
      topNotes: ['Amalfi Bergamot', 'Blood Orange', 'Petitgrain'],
      heartNotes: ['Crushed Basil', 'Neroli', 'White Tea'],
      baseNotes: ['Haitian Vetiver', 'Cedar', 'Ambrette'],
      images: [{ url: '/images/perfumes/bergamotto-sole.svg', alt: 'Vento Milano Bergamotto Sole' }],
      countryOfOrigin: 'Italy',
      manufacturerDetails: 'Vento Milano S.r.l., Milan, Italy',
      ingredients: 'Alcohol Denat., Parfum, Aqua, Limonene, Linalool.',
      longevity: '7–8 Hours',
      sillage: 'Moderate',
      occasion: ['Daytime', 'Travel', 'Resort'],
      isNewArrival: true,
      variants: [
        { sizeLabel: '30ml', sizeMl: 30, sku: 'VM-BERG-30', purchasePrice: 780, sellingPrice: 1499, mrp: 1899, stockQuantity: 20, weightGrams: 185 },
        { sizeLabel: '100ml', sizeMl: 100, sku: 'VM-BERG-100', purchasePrice: 1750, sellingPrice: 3299, mrp: 3999, stockQuantity: 11, weightGrams: 430 }
      ]
    }
  ];

  const subImages = (title) => [
    { url: '/images/perfumes/sub/atomizer-detail.svg', alt: `${title} Precision Atomizer` },
    { url: '/images/perfumes/sub/presentation-box.svg', alt: `${title} Presentation Coffret` },
    { url: '/images/perfumes/sub/authenticity-seal.svg', alt: `${title} Authenticity Seal` }
  ];

  const createdVariants = [];
  for (const pData of catalog) {
    const { variants, ...prodFields } = pData;
    const primaryImgs = prodFields.images || [];
    const mergedImages = [
      ...primaryImgs,
      ...subImages(prodFields.name).filter((s) => !primaryImgs.some((p) => p.url === s.url))
    ];
    const prices = variants.map((v) => v.sellingPrice);
    const product = await Product.findOneAndUpdate(
      { slug: prodFields.slug },
      { ...prodFields, images: mergedImages, minPrice: Math.min(...prices), maxPrice: Math.max(...prices) },
      { upsert: true, new: true }
    );

    for (const vData of variants) {
      const variant = await ProductVariant.findOneAndUpdate(
        { sku: vData.sku },
        { ...vData, product: product._id, lowStockThreshold: 5, isActive: true },
        { upsert: true, new: true }
      );
      const inv = await Inventory.findOneAndUpdate(
        { variant: variant._id },
        {
          product: product._id,
          variant: variant._id,
          quantityOnHand: vData.stockQuantity,
          lowStockThreshold: 5,
          reorderPoint: 10,
          lastRestockedAt: new Date()
        },
        { upsert: true, new: true }
      );
      const existingMov = await StockMovement.findOne({ variant: variant._id, movementType: 'initial_stock' });
      if (!existingMov) {
        await StockMovement.create({
          product: product._id,
          variant: variant._id,
          inventory: inv._id,
          quantity: vData.stockQuantity,
          previousStock: 0,
          newStock: vData.stockQuantity,
          movementType: 'initial_stock',
          referenceType: 'Manual',
          referenceNumber: variant.sku,
          unitCost: variant.purchasePrice,
          performedBy: admin._id,
          reason: 'Initial catalog seed stock'
        });
      }
      createdVariants.push({ product, variant });
    }
  }

  const existingPo = await PurchaseOrder.findOne({ poNumber: 'PO-2026-0001' });
  if (!existingPo) {
    const dadaVariants = createdVariants.filter((x) => x.variant.sku.startsWith('DADA-'));
    const po = await PurchaseOrder.create({
      poNumber: 'PO-2026-0001',
      invoiceNumber: 'DADA-INV-8841',
      purchaseDate: new Date(),
      supplier: dadaSupplier._id,
      subtotal: 18500,
      gstAmount: 3330,
      additionalCosts: 450,
      totalAmount: 22280,
      paidAmount: 22280,
      status: 'received',
      receivedAt: new Date(),
      notes: 'Opening DADA Perfumes stock procurement',
      createdBy: admin._id
    });
    const poItems = await PurchaseItem.insertMany(
      dadaVariants.slice(0, 3).map(({ product, variant }) => ({
        purchaseOrder: po._id,
        supplier: dadaSupplier._id,
        product: product._id,
        variant: variant._id,
        quantity: 20,
        unitCost: variant.purchasePrice,
        gstPercent: 18,
        gstAmount: Number((20 * variant.purchasePrice * 0.18).toFixed(2)),
        lineTotal: Number((20 * variant.purchasePrice * 1.18).toFixed(2))
      }))
    );
    po.items = poItems.map((i) => i._id);
    await po.save();
  }

  const futureDate = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);
  await Coupon.findOneAndUpdate(
    { code: 'ASTAR10' },
    {
      code: 'ASTAR10',
      description: '10% off your signature scent order above ₹599',
      type: 'percentage',
      value: 10,
      maxDiscount: 500,
      minOrderValue: 599,
      expiryDate: futureDate,
      perCustomerLimit: 3,
      isActive: true
    },
    { upsert: true, new: true }
  );

  await Coupon.findOneAndUpdate(
    { code: 'DADA15' },
    {
      code: 'DADA15',
      description: '15% off exclusively on DADA Perfumes',
      type: 'brand',
      value: 15,
      maxDiscount: 400,
      minOrderValue: 299,
      applicableBrands: [brands['dada-perfumes']._id],
      expiryDate: futureDate,
      perCustomerLimit: 2,
      isActive: true
    },
    { upsert: true, new: true }
  );

  await Coupon.findOneAndUpdate(
    { code: 'FREESHIP' },
    {
      code: 'FREESHIP',
      description: 'Complimentary Pan-India shipping on orders above ₹299',
      type: 'free_shipping',
      value: 0,
      minOrderValue: 299,
      expiryDate: futureDate,
      perCustomerLimit: 5,
      isActive: true
    },
    { upsert: true, new: true }
  );

  await TaxSetting.findOneAndUpdate(
    { isDefault: true },
    {
      name: 'GST Standard Perfumes (18%)',
      hsnCode: '33030050',
      gstRate: 18,
      cgstRate: 9,
      sgstRate: 9,
      igstRate: 18,
      isInclusive: true,
      stateOfOrigin: 'Maharashtra',
      gstin: '27ASTAR0000A1Z5',
      legalBusinessName: 'Astar Perfumes Retail Pvt. Ltd.',
      businessAddress: 'Bandra West, Mumbai, Maharashtra 400050, India',
      isDefault: true
    },
    { upsert: true, new: true }
  );

  await Setting.findOneAndUpdate(
    { key: 'shipping' },
    {
      key: 'shipping',
      value: {
        freeShippingThreshold: 0,
        standardCharge: 100,
        weightSurchargePer500g: 0,
        remoteZoneSurcharge: 0,
        remoteStates: [
          'Jammu & Kashmir',
          'Ladakh',
          'Assam',
          'Arunachal Pradesh',
          'Manipur',
          'Meghalaya',
          'Mizoram',
          'Nagaland',
          'Sikkim',
          'Tripura',
          'Andaman & Nicobar Islands',
          'Lakshadweep'
        ],
        dispatchWindowHours: 24
      }
    },
    { upsert: true }
  );

  await Setting.findOneAndUpdate(
    { key: 'payment' },
    {
      key: 'payment',
      value: {
        gateway: 'razorpay',
        acceptedMethods: { upi: true, cards: true, netbanking: true, wallets: true },
        autoCapture: true,
        estimatedFeePercent: 2.36,
        currency: 'INR'
      }
    },
    { upsert: true }
  );

  await Setting.findOneAndUpdate(
    { key: 'website' },
    {
      key: 'website',
      value: {
        storeName: 'Astar Perfumes',
        tagline: 'Discover Your Signature Scent.',
        supportEmail: 'concierge@astarperfumes.com',
        supportPhone: '+91 99999 99999',
        whatsappNumber: '919999999999',
        instagramHandle: '@astarperfumes',
        announcementText: '',
        socialLinks: {
          instagram: 'https://instagram.com/astarperfumes',
          facebook: '',
          youtube: '',
          pinterest: '',
          whatsapp: 'https://wa.me/919999999999'
        }
      }
    },
    { upsert: true }
  );

  console.log('Seed completed successfully! Admin: admin@astarperfumes.com / Admin@Astar2026');
  if (shouldDisconnect) await mongoose.disconnect();
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seedDatabase().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}
