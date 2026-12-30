export type CatalogSeedCategory = Readonly<{
  id: string;
  parentId: string;
  slug: string;
  name: string;
  skuPrefix: string;
  productCount: number;
}>;

export const CATALOG_SEED_ROOTS = [
  { id: 'thoi-trang-nam', slug: 'thoi-trang-nam', name: 'Thời trang nam' },
  { id: 'thoi-trang-nu', slug: 'thoi-trang-nu', name: 'Thời trang nữ' },
  {
    id: 'phu-kien-thoi-trang',
    slug: 'phu-kien-thoi-trang',
    name: 'Phụ kiện thời trang',
  },
  { id: 'giay-dep', slug: 'giay-dep', name: 'Giày dép' },
] as const;

export const CATALOG_SEED_CATEGORIES: readonly CatalogSeedCategory[] = [
  {
    id: 'ao-thun-nam',
    parentId: 'thoi-trang-nam',
    slug: 'ao-thun-nam',
    name: 'Áo thun',
    skuPrefix: 'MN-TEE',
    productCount: 150,
  },
  {
    id: 'ao-so-mi-nam',
    parentId: 'thoi-trang-nam',
    slug: 'ao-so-mi-nam',
    name: 'Áo sơ mi',
    skuPrefix: 'MN-SHIRT',
    productCount: 150,
  },
  {
    id: 'ao-polo-nam',
    parentId: 'thoi-trang-nam',
    slug: 'ao-polo-nam',
    name: 'Áo polo',
    skuPrefix: 'MN-POLO',
    productCount: 100,
  },
  {
    id: 'ao-khoac-nam',
    parentId: 'thoi-trang-nam',
    slug: 'ao-khoac-nam',
    name: 'Áo khoác',
    skuPrefix: 'MN-JACKET',
    productCount: 100,
  },
  {
    id: 'quan-jean-nam',
    parentId: 'thoi-trang-nam',
    slug: 'quan-jean-nam',
    name: 'Quần jean',
    skuPrefix: 'MN-JEAN',
    productCount: 100,
  },
  {
    id: 'quan-kaki-quan-tay-nam',
    parentId: 'thoi-trang-nam',
    slug: 'quan-kaki-quan-tay-nam',
    name: 'Quần kaki / quần tây',
    skuPrefix: 'MN-TROUSER',
    productCount: 100,
  },
  {
    id: 'quan-short-nam',
    parentId: 'thoi-trang-nam',
    slug: 'quan-short-nam',
    name: 'Quần short',
    skuPrefix: 'MN-SHORT',
    productCount: 100,
  },
  {
    id: 'ao-thun-nu',
    parentId: 'thoi-trang-nu',
    slug: 'ao-thun-nu',
    name: 'Áo thun nữ',
    skuPrefix: 'WN-TEE',
    productCount: 120,
  },
  {
    id: 'ao-so-mi-ao-kieu-nu',
    parentId: 'thoi-trang-nu',
    slug: 'ao-so-mi-ao-kieu-nu',
    name: 'Áo sơ mi / áo kiểu',
    skuPrefix: 'WN-SHIRT',
    productCount: 120,
  },
  {
    id: 'vay-dam',
    parentId: 'thoi-trang-nu',
    slug: 'vay-dam',
    name: 'Váy / đầm',
    skuPrefix: 'WN-DRESS',
    productCount: 180,
  },
  {
    id: 'chan-vay',
    parentId: 'thoi-trang-nu',
    slug: 'chan-vay',
    name: 'Chân váy',
    skuPrefix: 'WN-SKIRT',
    productCount: 100,
  },
  {
    id: 'quan-jean-nu',
    parentId: 'thoi-trang-nu',
    slug: 'quan-jean-nu',
    name: 'Quần jean',
    skuPrefix: 'WN-JEAN',
    productCount: 100,
  },
  {
    id: 'quan-dai-nu',
    parentId: 'thoi-trang-nu',
    slug: 'quan-dai-nu',
    name: 'Quần dài',
    skuPrefix: 'WN-TROUSER',
    productCount: 100,
  },
  {
    id: 'ao-khoac-nu',
    parentId: 'thoi-trang-nu',
    slug: 'ao-khoac-nu',
    name: 'Áo khoác',
    skuPrefix: 'WN-JACKET',
    productCount: 80,
  },
  {
    id: 'tui-xach',
    parentId: 'phu-kien-thoi-trang',
    slug: 'tui-xach',
    name: 'Túi xách',
    skuPrefix: 'ACC-BAG',
    productCount: 80,
  },
  {
    id: 'balo',
    parentId: 'phu-kien-thoi-trang',
    slug: 'balo',
    name: 'Balo',
    skuPrefix: 'ACC-BACKPACK',
    productCount: 40,
  },
  {
    id: 'vi',
    parentId: 'phu-kien-thoi-trang',
    slug: 'vi',
    name: 'Ví',
    skuPrefix: 'ACC-WALLET',
    productCount: 40,
  },
  {
    id: 'that-lung',
    parentId: 'phu-kien-thoi-trang',
    slug: 'that-lung',
    name: 'Thắt lưng',
    skuPrefix: 'ACC-BELT',
    productCount: 40,
  },
  {
    id: 'non-mu',
    parentId: 'phu-kien-thoi-trang',
    slug: 'non-mu',
    name: 'Nón / mũ',
    skuPrefix: 'ACC-HAT',
    productCount: 50,
  },
  {
    id: 'giay-sneaker',
    parentId: 'giay-dep',
    slug: 'giay-sneaker',
    name: 'Giày sneaker',
    skuPrefix: 'SHO-SNEAKER',
    productCount: 70,
  },
  {
    id: 'giay-sandal-dep',
    parentId: 'giay-dep',
    slug: 'giay-sandal-dep',
    name: 'Giày sandal / dép',
    skuPrefix: 'SHO-SANDAL',
    productCount: 40,
  },
  {
    id: 'giay-da-cong-so',
    parentId: 'giay-dep',
    slug: 'giay-da-cong-so',
    name: 'Giày da / giày công sở',
    skuPrefix: 'SHO-LEATHER',
    productCount: 40,
  },
];

export const CATALOG_SEED_TOTAL = CATALOG_SEED_CATEGORIES.reduce(
  (total, category) => total + category.productCount,
  0,
);
