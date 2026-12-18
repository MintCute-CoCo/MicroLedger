import { assertDestructiveOperationAllowed } from '../target-guard.js';

const PRODUCT_COUNT = 500;
const CATEGORY_DEFS = [
  { name: 'Processors', models: ['Intel Core i3-14100F', 'Intel Core i5-14400F', 'Intel Core i7-14700K', 'AMD Ryzen 5 7600X', 'AMD Ryzen 7 7800X3D'] },
  { name: 'Motherboards', models: ['MSI B760M Gaming Plus WiFi', 'ASUS TUF Gaming B650-PLUS WiFi', 'Gigabyte B760M AORUS Elite', 'MSI MAG Z790 Tomahawk WiFi', 'ASUS ROG Strix B760-A'] },
  { name: 'Graphics Cards', models: ['MSI Gaming X Trio RX 6800 XT 16GB', 'ASUS Dual GeForce RTX 4060 8GB', 'Gigabyte Windforce RTX 4070 12GB', 'MSI Ventus 2X RTX 4060 Ti', 'ASUS TUF Gaming RX 7800 XT'] },
  { name: 'Memory', models: ['Corsair Vengeance LPX 32GB DDR4', 'Kingston Fury Beast 16GB DDR5', 'G.Skill Ripjaws S5 32GB DDR5', 'Corsair Dominator Titanium 64GB', 'Kingston Fury Renegade 32GB DDR4'] },
  { name: 'Storage', models: ['WD Black SN850X 1TB NVMe', 'Kingston NV2 500GB PCIe 4.0', 'Samsung 990 PRO 2TB NVMe', 'WD Blue SN580 1TB NVMe', 'Kingston KC3000 1TB NVMe'] },
  { name: 'Power Supplies', models: ['Corsair RM750e 750W Gold', 'Seasonic Focus GX-850 850W', 'MSI MAG A650BN 650W Bronze', 'ASUS TUF Gaming 750W Gold', 'Corsair RM1000x 1000W Gold'] },
  { name: 'Cooling', models: ['DeepCool AK400 Zero Dark', 'Thermalright Peerless Assassin 120', 'Corsair iCUE H100i RGB 240mm', 'Noctua NH-D15 Chromax Black', 'MSI MAG CoreLiquid E240'] },
  { name: 'PC Cases', models: ['NZXT H5 Flow Mid-Tower', 'Corsair 4000D Airflow ATX', 'Lian Li Lancool 216 Mesh', 'MSI MPG Gungnir 110R', 'ASUS Prime AP201 MicroATX'] },
  { name: 'Networking', models: ['TP-Link Archer AX55 WiFi 6', 'ASUS RT-AX57 Dual Band', 'TP-Link TL-SG108 8-Port Switch', 'ASUS PCE-AX3000 PCIe WiFi 6', 'TP-Link Archer TX55E Adapter'] },
  { name: 'Peripherals', models: ['Logitech G502 HERO Mouse', 'Keychron K2 Pro Mechanical', 'Logitech G Pro X Headset', 'ASUS TUF Gaming M3 Gen II', 'Corsair K70 RGB Pro Keyboard'] },
];
const VARIANTS = ['Box', 'Tray', 'OC', 'Pro', 'Plus', 'V2', 'SE', 'Edition', 'Rev-A', 'Rev-B'];

/**
 * Optional 500-product PC hardware UAT catalogue; never runs with normal `npm run seed`.
 *
 * @param {import('knex').Knex} knex - Knex query builder client.
 * @returns {Promise<void>} Resolves when UAT catalog seeding completes.
 */
export async function seed(knex) {
  if (process.env.UAT_SEED_CONFIRM !== 'YES') {
    throw new Error('Set UAT_SEED_CONFIRM=YES to add the 500-product UAT catalogue');
  }
  assertDestructiveOperationAllowed(process.env.DATABASE_URL);

  await knex.transaction(async (trx) => {
    const admin = await trx('users')
      .where({ role: 'admin', status: 'active' })
      .orderBy('id', 'asc')
      .first('id');
    if (!admin) throw new Error('An active Admin is required before seeding UAT products');

    const categories = new Map();
    for (const { name } of CATEGORY_DEFS) {
      let category = await trx('categories').whereRaw('lower(name) = lower(?)', [name]).first('id');
      if (!category) {
        [category] = await trx('categories').insert({ name, description: `PC hardware ${name.toLowerCase()} catalogue` }).returning('id');
      }
      categories.set(name, category.id);
    }

    const skuList = Array.from({ length: PRODUCT_COUNT }, (_, index) => `UAT-${String(index + 1).padStart(4, '0')}`);
    const existingRows = await trx('products')
      .whereRaw('lower(sku) = ANY(?)', [skuList.map((sku) => sku.toLowerCase())])
      .select('sku');
    const existing = new Set(existingRows.map(({ sku }) => sku.toUpperCase()));
    const products = skuList.flatMap((sku, offset) => {
      if (existing.has(sku)) return [];
      const index = offset + 1;
      const categoryDef = CATEGORY_DEFS[offset % CATEGORY_DEFS.length];
      const model = categoryDef.models[Math.floor(offset / CATEGORY_DEFS.length) % categoryDef.models.length];
      const variant = VARIANTS[Math.floor(offset / (CATEGORY_DEFS.length * categoryDef.models.length)) % VARIANTS.length];
      const batchCode = String(Math.floor(offset / 50) + 1).padStart(2, '0');
      return [{
        sku,
        name: `${model} (${variant} ${batchCode})`,
        category_id: categories.get(categoryDef.name),
        unit: 'pcs',
        cost_price: String(120000 + (index % 30) * 25000),
        selling_price: String(250000 + (index % 120) * 35000),
        stock_qty: index % 17 === 0 ? 3 : 8 + (index % 43),
        reorder_level: 5,
        warranty_months: [0, 6, 12, 24][index % 4],
        tracks_serial: index % 25 === 0,
      }];
    });

    if (products.length === 0) return;
    const inserted = await trx('products').insert(products).returning(['id', 'stock_qty']);
    await trx('inventory_transactions').insert(inserted.map((product) => ({
      product_id: product.id,
      type: 'opening',
      quantity_change: product.stock_qty,
      balance_after: product.stock_qty,
      reason: 'UAT PC hardware opening stock',
      user_id: admin.id,
    })));
  });
}
