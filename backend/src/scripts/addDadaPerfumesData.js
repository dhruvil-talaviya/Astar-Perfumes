import mongoose from 'mongoose';
import { env } from '../config/env.js';
import {
  AuditLog,
  Brand,
  Cart,
  Category,
  Complaint,
  ContactMessage,
  Coupon,
  Customer,
  EmailJob,
  EmailQuota,
  Expense,
  Inventory,
  Notification,
  Order,
  OrderItem,
  Payment,
  Product,
  ProductVariant,
  PurchaseItem,
  PurchaseOrder,
  Review,
  Shipment,
  StockMovement,
  Supplier,
  User,
  Wishlist
} from '../models/index.js';
import { adjustVariantStock, ensureInventoryForVariant, syncProductPriceRange } from '../services/inventoryService.js';

const DEMO_PRODUCT_SLUGS = [
  'al-haramain-royal-oud-sultan',
  'vento-milano-bergamotto-sole',
  'maison-lumiere-rose-dor',
  'dada-noir-reserve-edp',
  'dada-aqua-blanc-edp',
  'dada-velvet-saffron-extrait',
  'maison-lumiere-iris-velours'
];

const DEMO_BRAND_SLUGS = ['maison-lumiere', 'vento-milano', 'al-haramain-oud'];

export const DADA_PRODUCTS = [
  {
    name: 'Ad Special',
    slug: 'ad-special',
    gender: 'unisex',
    fragranceFamily: 'Oriental',
    concentration: 'Extrait de Parfum',
    shortDescription: 'Signature Dada Perfumes blend with spiced saffron warmth and refined woody depth.',
    description:
      'Ad Special by Dada Perfumes balances aromatic spice, subtle floral heart accords, and long-lasting resinous woods crafted for everyday luxury and evening wear.',
    topNotes: ['Saffron', 'Cardamom', 'Bergamot'],
    heartNotes: ['Turkish Rose', 'Amberwood'],
    baseNotes: ['Sandalwood', 'White Musk', 'Cedar'],
    image: '/images/perfumes/dada-saffron.svg',
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
    variants: [
      { sizeLabel: '60ml', sizeMl: 60, sku: 'DADA-ADSPEC-60', purchasePrice: 489, sellingPrice: 699, mrp: 769, weightGrams: 300, stockQuantity: 25 },
      { sizeLabel: '100ml', sizeMl: 100, sku: 'DADA-ADSPEC-100', purchasePrice: 699, sellingPrice: 999, mrp: 1099, weightGrams: 430, stockQuantity: 25 }
    ]
  },
  {
    name: 'Dubai Night',
    slug: 'dubai-night',
    gender: 'unisex',
    fragranceFamily: 'Amber',
    concentration: 'Extrait de Parfum',
    shortDescription: 'Opulent nocturnal amber, warm spices, and smoky oud inspired by Dubai evenings.',
    description:
      'Dubai Night by Dada Perfumes opens with rich spiced citrus over a decadent heart of warm amber, smoky incense, and velvety woods for commanding nighttime sillage.',
    topNotes: ['Black Pepper', 'Saffron', 'Pink Grapefruit'],
    heartNotes: ['Amber Resin', 'Labdanum', 'Rosewood'],
    baseNotes: ['Dark Oud', 'Vanilla Bean', 'Patchouli'],
    image: '/images/perfumes/dada-noir.svg',
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
    variants: [
      { sizeLabel: '60ml', sizeMl: 60, sku: 'DADA-DUBAINIGHT-60', purchasePrice: 559, sellingPrice: 799, mrp: 879, weightGrams: 300, stockQuantity: 25 },
      { sizeLabel: '100ml', sizeMl: 100, sku: 'DADA-DUBAINIGHT-100', purchasePrice: 839, sellingPrice: 1199, mrp: 1319, weightGrams: 430, stockQuantity: 25 }
    ]
  },
  {
    name: 'Cool Mind',
    slug: 'cool-mind',
    gender: 'unisex',
    fragranceFamily: 'Aquatic',
    concentration: 'Eau de Parfum',
    shortDescription: 'Crisp marine breeze, zesty bergamot, and clean cedarwood freshness.',
    description:
      'Cool Mind by Dada Perfumes delivers an invigorating wave of Mediterranean citrus, crushed mint, and aquatic minerals anchored by clean cedar and white musk.',
    topNotes: ['Sicilian Bergamot', 'Sea Salt', 'Crisp Mint'],
    heartNotes: ['Lavender', 'Neroli', 'Geranium'],
    baseNotes: ['Driftwood', 'White Musk', 'Vetiver'],
    image: '/images/perfumes/dada-aqua.svg',
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: false,
    variants: [
      { sizeLabel: '60ml', sizeMl: 60, sku: 'DADA-COOLMIND-60', purchasePrice: 559, sellingPrice: 799, mrp: 879, weightGrams: 300, stockQuantity: 25 },
      { sizeLabel: '100ml', sizeMl: 100, sku: 'DADA-COOLMIND-100', purchasePrice: 839, sellingPrice: 1199, mrp: 1319, weightGrams: 430, stockQuantity: 25 }
    ]
  },
  {
    name: 'Al Oud',
    slug: 'al-oud',
    gender: 'unisex',
    fragranceFamily: 'Oud',
    concentration: 'Extrait de Parfum',
    shortDescription: 'Deep aged agarwood layered with royal saffron and warm balsamic incense.',
    description:
      'Al Oud by Dada Perfumes showcases traditional aged agarwood balanced with Damask rose, spicy saffron, and smooth smoky amber for enduring presence.',
    topNotes: ['Saffron', 'Nutmeg'],
    heartNotes: ['Cambodian Oud', 'Damask Rose'],
    baseNotes: ['Aged Agarwood', 'Balsam', 'Sandalwood'],
    image: '/images/perfumes/royal-oud.svg',
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
    variants: [
      { sizeLabel: '60ml', sizeMl: 60, sku: 'DADA-ALOUD-60', purchasePrice: 559, sellingPrice: 799, mrp: 879, weightGrams: 300, stockQuantity: 25 },
      { sizeLabel: '100ml', sizeMl: 100, sku: 'DADA-ALOUD-100', purchasePrice: 839, sellingPrice: 1199, mrp: 1319, weightGrams: 430, stockQuantity: 25 }
    ]
  },
  {
    name: 'Arabic',
    slug: 'arabic',
    gender: 'unisex',
    fragranceFamily: 'Oriental',
    concentration: 'Extrait de Parfum',
    shortDescription: 'Warm Arabian spices, golden honeyed amber, and noble frankincense.',
    description:
      'Arabic by Dada Perfumes captures heritage Middle Eastern perfumery with spiced cardamom, sweet resinous amber, and deep woody-musk richness.',
    topNotes: ['Cardamom', 'Cinnamon Bark', 'Mandarin'],
    heartNotes: ['Frankincense', 'Honeyed Amber', 'Rose'],
    baseNotes: ['Oud Accord', 'Tonka Bean', 'Musk'],
    image: '/images/perfumes/bergamotto-sole.svg',
    isBestSeller: false,
    isNewArrival: true,
    isFeatured: false,
    variants: [
      { sizeLabel: '60ml', sizeMl: 60, sku: 'DADA-ARABIC-60', purchasePrice: 559, sellingPrice: 799, mrp: 879, weightGrams: 300, stockQuantity: 25 },
      { sizeLabel: '100ml', sizeMl: 100, sku: 'DADA-ARABIC-100', purchasePrice: 839, sellingPrice: 1199, mrp: 1319, weightGrams: 430, stockQuantity: 25 }
    ]
  },
  {
    name: 'Royal Purple Oud',
    slug: 'royal-purple-oud',
    gender: 'unisex',
    fragranceFamily: 'Oud',
    concentration: 'Extrait de Parfum',
    shortDescription: 'Velvety purple iris, dark plum, and smoky royal oud wood.',
    description:
      'Royal Purple Oud by Dada Perfumes pairs rich blackcurrant and powdery purple iris with smooth smoked oud wood and creamy sandalwood.',
    topNotes: ['Blackcurrant', 'Pink Pepper', 'Bergamot'],
    heartNotes: ['Purple Iris', 'Velvet Rose', 'Cashmere Wood'],
    baseNotes: ['Royal Oud', 'Sandalwood', 'Ambergris'],
    image: '/images/perfumes/iris-velours.svg',
    isBestSeller: true,
    isNewArrival: true,
    isFeatured: true,
    variants: [
      { sizeLabel: '60ml', sizeMl: 60, sku: 'DADA-ROYALPURPLEOUD-60', purchasePrice: 489, sellingPrice: 699, mrp: 769, weightGrams: 300, stockQuantity: 25 },
      { sizeLabel: '100ml', sizeMl: 100, sku: 'DADA-ROYALPURPLEOUD-100', purchasePrice: 699, sellingPrice: 999, mrp: 1099, weightGrams: 430, stockQuantity: 25 }
    ]
  }
];

export async function clearMockHistory() {
  const demoProducts = await Product.find({ slug: { $in: DEMO_PRODUCT_SLUGS } }).distinct('_id');
  const demoVariants = demoProducts.length
    ? await ProductVariant.find({ product: { $in: demoProducts } }).distinct('_id')
    : [];

  await Promise.all([
    Order.deleteMany({}),
    OrderItem.deleteMany({}),
    Payment.deleteMany({}),
    Shipment.deleteMany({}),
    PurchaseOrder.deleteMany({}),
    PurchaseItem.deleteMany({}),
    Expense.deleteMany({}),
    Review.deleteMany({}),
    ContactMessage.deleteMany({}),
    Complaint.deleteMany({}),
    StockMovement.deleteMany({}),
    Notification.deleteMany({}),
    EmailJob.deleteMany({}),
    EmailQuota.deleteMany({}),
    AuditLog.deleteMany({}),
    Customer.deleteMany({ $or: [{ email: 'customer@astarperfumes.com' }, { user: null }, { isGuest: true }] }),
    Customer.updateMany(
      { user: { $ne: null }, email: { $ne: 'customer@astarperfumes.com' } },
      { $set: { totalOrders: 0, totalSpent: 0, lastOrderAt: null } }
    ),
    Cart.updateMany({}, { $set: { items: [], couponCode: '' } }),
    Wishlist.updateMany({}, { $set: { products: [] } }),
    Coupon.deleteMany({}),
    User.deleteMany({ email: 'customer@astarperfumes.com' }),
    Supplier.deleteMany({ companyName: { $ne: 'Dada Perfumes' } }),
    ...(demoVariants.length ? [Inventory.deleteMany({ variant: { $in: demoVariants } }), ProductVariant.deleteMany({ _id: { $in: demoVariants } })] : []),
    ...(demoProducts.length ? [Product.deleteMany({ _id: { $in: demoProducts } })] : []),
    Brand.deleteMany({ slug: { $in: DEMO_BRAND_SLUGS } }),
    Product.updateMany({}, { $set: { totalSold: 0, reviewCount: 0, averageRating: 0 } })
  ]);
}

export async function recordInitialStockAndSupplierBill({
  supplier,
  variants,
  quantityPerVariant = 100,
  poNumber = 'PO-2026-DADA-0001',
  invoiceNumber = 'DADA-BILL-001'
} = {}) {
  const existingPo = await PurchaseOrder.findOne({ poNumber }).lean();
  if (existingPo) {
    return { purchaseOrder: existingPo, created: false };
  }

  const targetVariants = Array.isArray(variants) && variants.length
    ? variants
    : await ProductVariant.find({ isActive: true }).sort({ product: 1, sizeMl: 1 }).exec();

  if (!supplier || !targetVariants.length) {
    throw new Error('Supplier and active variants are required to record supplier bill');
  }

  const variantIds = targetVariants.map((v) => v._id);
  await Promise.all([
    ProductVariant.updateMany({ _id: { $in: variantIds } }, { $set: { stockQuantity: 0 } }),
    Inventory.updateMany({ variant: { $in: variantIds } }, { $set: { quantityOnHand: 0 } }),
    StockMovement.deleteMany({ variant: { $in: variantIds } })
  ]);

  let subtotal = 0;
  const preparedItems = [];
  for (const v of targetVariants) {
    const unitCost = Number(v.purchasePrice || 0);
    const lineTotal = Number((unitCost * quantityPerVariant).toFixed(2));
    subtotal += lineTotal;
    preparedItems.push({
      supplier: supplier._id,
      product: v.product,
      variant: v._id,
      quantity: quantityPerVariant,
      unitCost,
      gstPercent: 0,
      gstAmount: 0,
      lineTotal
    });
  }

  const totalAmount = Number(subtotal.toFixed(2));
  const po = await PurchaseOrder.create({
    poNumber,
    invoiceNumber,
    purchaseDate: new Date(),
    supplier: supplier._id,
    subtotal: totalAmount,
    gstAmount: 0,
    additionalCosts: 0,
    totalAmount,
    paidAmount: 0,
    status: 'received',
    receivedAt: new Date(),
    notes: `Initial stock of ${quantityPerVariant} bottles each across all ${targetVariants.length} Dada Perfumes SKUs`
  });

  const createdItems = await PurchaseItem.insertMany(
    preparedItems.map((item) => ({ ...item, purchaseOrder: po._id }))
  );
  po.items = createdItems.map((i) => i._id);
  await po.save();

  for (const item of createdItems) {
    await adjustVariantStock({
      variantId: item.variant,
      quantityDelta: item.quantity,
      movementType: 'purchase_in',
      referenceType: 'PurchaseOrder',
      referenceNumber: po.poNumber,
      referenceId: po._id,
      reason: `Supplier bill ${invoiceNumber} received from ${supplier.companyName} (${item.quantity} bottles)`,
      unitCost: item.unitCost
    });
  }

  return { purchaseOrder: po, created: true };
}

export async function applyDadaPerfumesCatalog({ cleanHistory = false, stock100Bill = false } = {}) {
  const shouldDisconnect = mongoose.connection.readyState === 0;
  if (shouldDisconnect) {
    await mongoose.connect(env.MONGODB_URI);
  }

  if (cleanHistory) {
    await clearMockHistory();
  }

  // Ensure single active Brand: Dada Perfumes (reuse existing dada-perfumes brand cleanly)
  const brand = await Brand.findOneAndUpdate(
    { slug: 'dada-perfumes' },
    {
      name: 'Dada Perfumes',
      slug: 'dada-perfumes',
      tagline: 'Signature Artisanal Perfumery from Surat',
      description:
        'Dada Perfumes crafts long lasting oriental, oud, and fresh fine fragrances formulated for the Indian climate.',
      logoUrl: '/images/brands/dada-perfumes-logo.jpg',
      countryOfOrigin: 'India',
      isFeatured: true,
      isActive: true,
      displayOrder: 1
    },
    { upsert: true, returnDocument: 'after' }
  );

  // Ensure only ONE Supplier record for Dada Perfumes
  const existingDadaSuppliers = await Supplier.find({
    $or: [{ companyName: /^dada perfumes$/i }, { name: /^dada perfumes$/i }]
  })
    .sort({ createdAt: 1 })
    .exec();

  let supplier = existingDadaSuppliers[0] || null;
  if (existingDadaSuppliers.length > 1) {
    const duplicateIds = existingDadaSuppliers.slice(1).map((s) => s._id);
    await Supplier.deleteMany({ _id: { $in: duplicateIds } });
  }

  if (supplier) {
    supplier.name = 'Dada Perfumes';
    supplier.companyName = 'Dada Perfumes';
    supplier.contactPerson = 'Dada Perfumes';
    supplier.supplierType = 'Perfume Manufacturer / Supplier';
    supplier.location = 'Surat, Gujarat, India';
    supplier.address = {
      line1: 'Surat, Gujarat, India',
      line2: '',
      city: 'Surat',
      state: 'Gujarat',
      pincode: '',
      country: 'India'
    };
    supplier.brandsSupplied = [brand._id];
    supplier.status = 'active';
    await supplier.save();
  } else {
    supplier = await Supplier.create({
      name: 'Dada Perfumes',
      companyName: 'Dada Perfumes',
      contactPerson: 'Dada Perfumes',
      supplierType: 'Perfume Manufacturer / Supplier',
      location: 'Surat, Gujarat, India',
      phone: '',
      email: '',
      address: {
        line1: 'Surat, Gujarat, India',
        line2: '',
        city: 'Surat',
        state: 'Gujarat',
        pincode: '',
        country: 'India'
      },
      brandsSupplied: [brand._id],
      status: 'active'
    });
  }

  const defaultCategory =
    (await Category.findOne({ slug: 'eau-de-parfum' }).lean()) ||
    (await Category.findOne({ isActive: true }).lean());

  const upsertedProducts = [];
  const upsertedVariants = [];

  for (const item of DADA_PRODUCTS) {
    const { variants, image, ...productFields } = item;
    const existingProd = await Product.findOne({ slug: productFields.slug }).select('images').lean();
    const keepUploadedImages =
      existingProd?.images?.length &&
      existingProd.images.some((img) => img?.url && !String(img.url).startsWith('/images/perfumes/'));
    const nextImages = keepUploadedImages
      ? existingProd.images
      : [{ url: image, alt: `${productFields.name} by Dada Perfumes` }];

    const product = await Product.findOneAndUpdate(
      { slug: productFields.slug },
      {
        ...productFields,
        brand: brand._id,
        supplier: supplier._id,
        category: defaultCategory?._id || null,
        images: nextImages,
        countryOfOrigin: 'India',
        manufacturerDetails: 'Dada Perfumes, Surat, Gujarat, India',
        longevity: '10-12 Hours',
        sillage: 'Strong',
        isActive: true
      },
      { upsert: true, returnDocument: 'after' }
    );
    upsertedProducts.push(product);

    for (const v of variants) {
      let variant = await ProductVariant.findOne({ product: product._id, sizeLabel: v.sizeLabel });
      if (variant) {
        variant.sizeMl = v.sizeMl;
        variant.sku = v.sku.toUpperCase();
        variant.purchasePrice = v.purchasePrice;
        variant.sellingPrice = v.sellingPrice;
        variant.mrp = v.mrp;
        variant.weightGrams = v.weightGrams;
        variant.images = nextImages;
        variant.isActive = true;
        await variant.save();
      } else {
        variant = await ProductVariant.create({
          product: product._id,
          sizeLabel: v.sizeLabel,
          sizeMl: v.sizeMl,
          sku: v.sku.toUpperCase(),
          purchasePrice: v.purchasePrice,
          sellingPrice: v.sellingPrice,
          mrp: v.mrp,
          stockQuantity: v.stockQuantity,
          weightGrams: v.weightGrams,
          images: nextImages,
          isActive: true
        });
      }
      await ensureInventoryForVariant(variant);
      upsertedVariants.push(variant);
    }

    await syncProductPriceRange(product._id);
  }

  let supplierBillResult = null;
  if (stock100Bill) {
    supplierBillResult = await recordInitialStockAndSupplierBill({
      supplier,
      variants: upsertedVariants,
      quantityPerVariant: 100
    });
  }

  if (shouldDisconnect) {
    await mongoose.disconnect();
  }

  return {
    brand,
    supplier,
    products: upsertedProducts,
    variants: upsertedVariants,
    supplierBill: supplierBillResult
  };
}

if (process.argv[1] && process.argv[1].endsWith('addDadaPerfumesData.js')) {
  const cleanHistory = process.argv.includes('--clean-history');
  const stock100Bill = process.argv.includes('--stock-100-bill');
  applyDadaPerfumesCatalog({ cleanHistory, stock100Bill })
    .then((res) => {
      console.log(
        `Dada Perfumes catalog sync complete (${res.products.length} products, ${res.variants.length} variants, supplier="${res.supplier.companyName}", cleanHistory=${cleanHistory}, stock100Bill=${stock100Bill}).`
      );
    })
    .catch((err) => {
      console.error('Dada Perfumes catalog sync failed:', err);
      process.exit(1);
    });
}
