import Product from '../models/Product.js';
import fetch from 'node-fetch';

const LISTING_FIELDS = 'name price rating photo description category images isEnabled createdAt';
const listCache = new Map();
const CACHE_MS = 15000;

function cacheKey(parts) {
  return JSON.stringify(parts);
}

function readCache(key) {
  const hit = listCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_MS) {
    listCache.delete(key);
    return null;
  }
  return hit.data;
}

function writeCache(key, data) {
  if (listCache.size > 40) {
    const oldest = listCache.keys().next().value;
    listCache.delete(oldest);
  }
  listCache.set(key, { at: Date.now(), data });
}

export function clearProductListCache() {
  listCache.clear();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isAdminRequest(req) {
  const user = (req.user && req.user.id && req.user) || req.session?.user || null;
  return Boolean(user && (user.userType === 'admin' || user.userType === 'host'));
}

export const getAllProducts = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 24, 1), 60);
    const search = String(req.query.q || req.query.search || '').trim();
    const category = String(req.query.category || '').trim().toLowerCase();
    const includeDisabled = req.query.includeDisabled === '1';
    const sortKey = String(req.query.sort || 'newest');

    if (includeDisabled && !isAdminRequest(req)) {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const filter = {};
    if (!includeDisabled) filter.isEnabled = { $ne: false };
    if (category && category !== 'all') filter.category = category;
    if (search) {
      const safe = escapeRegex(search);
      filter.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } },
      ];
    }

    const sort =
      sortKey === 'price_asc' ? { price: 1 } :
      sortKey === 'price_desc' ? { price: -1 } :
      sortKey === 'rating_desc' ? { rating: -1 } :
      { createdAt: -1 };

    const key = cacheKey({ page, limit, search, category, includeDisabled, sortKey });
    if (!includeDisabled) {
      const cached = readCache(key);
      if (cached) {
        res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
        res.set('X-Cache', 'HIT');
        return res.json(cached);
      }
    }

    const [products, total] = await Promise.all([
      Product.find(filter).select(LISTING_FIELDS).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);

    const payload = {
      products,
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    };

    if (!includeDisabled) writeCache(key, payload);

    res.set(
      'Cache-Control',
      includeDisabled ? 'private, no-store' : 'public, max-age=15, stale-while-revalidate=60'
    );
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getProductsByCategory = async (req, res) => {
  try {
    const { category } = req.params;
    console.log('\n=== GET PRODUCTS BY CATEGORY ===');
    console.log('📂 Category requested:', category);
    
    const products = await Product.find({
      category: category.toLowerCase(),
      isEnabled: { $ne: false },
    }).select(LISTING_FIELDS).sort({ createdAt: -1 }).lean();
    
    console.log(`✅ Found ${products.length} products in category "${category}"`);
    console.log('==========================\n');
    
    res.json(products);
  } catch (err) {
    console.error('❌ Category filter error:', err);
    res.status(500).json({ error: err.message });
  }
};

export const getProductById = async (req, res) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
      return res.status(404).json({ error: 'Product not found' });
    }
    const product = await Product.findById(req.params.id).lean();
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.set('Cache-Control', 'public, max-age=30');
    res.json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const createProduct = async (req, res) => {
  try {
    console.log('\n=== CREATE PRODUCT DEBUG ===');
    console.log('📦 Request body:', JSON.stringify(req.body, null, 2));
    console.log('📂 Category received:', req.body.category);
    
    const newProduct = new Product(req.body);
    await newProduct.save();
    clearProductListCache();
    
    console.log('✅ Product saved successfully!');
    console.log('   - Product ID:', newProduct._id);
    console.log('   - Name:', newProduct.name);
    console.log('   - Category:', newProduct.category);
    console.log('   - Price:', newProduct.price);
    console.log('==========================\n');
    
    res.json(newProduct);
  } catch (err) {
    console.error('❌ Product creation error:', err);
    res.status(500).json({ error: err.message });
  }
};

export const updateProduct = async (req, res) => {
  try {
    console.log('\n=== UPDATE PRODUCT DEBUG ===');
    console.log('📝 Product ID:', req.params.id);
    console.log('📦 Update data:', JSON.stringify(req.body, null, 2));
    
    // Find the existing product first
    const existingProduct = await Product.findById(req.params.id);
    if (!existingProduct) {
      console.log('❌ Product not found');
      return res.status(404).json({ error: 'Product not found' });
    }
    
    console.log('📸 Existing images:', existingProduct.images);
    console.log('📸 New images:', req.body.images);
    
    // Update the product with new data
    const updatedProduct = await Product.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    
    console.log('✅ Product updated successfully!');
    console.log('   - Product ID:', updatedProduct._id);
    console.log('   - Name:', updatedProduct.name);
    console.log('   - Category:', updatedProduct.category);
    console.log('   - Photo:', updatedProduct.photo);
    console.log('   - Images:', updatedProduct.images);
    console.log('==========================\n');
    
    clearProductListCache();
    res.json(updatedProduct);
  } catch (err) {
    console.error('❌ Product update error:', err);
    res.status(500).json({ error: err.message });
  }
};

export const deleteProduct = async (req, res) => {
  try {
    const deletedProduct = await Product.findByIdAndDelete(req.params.id);
    if (!deletedProduct) {
      return res.status(404).json({ error: 'Product not found' });
    }
    clearProductListCache();
    res.json({ message: 'Product deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const seedProducts = async (req, res) => {
  try {
    const count = await Product.countDocuments();
    console.log(`📊 Current products: ${count}`);
    
    if (count >= 25) {
      return res.json({ 
        message: 'Database already seeded (>=25 products).', 
        count: count 
      });
    }

    console.log('🌐 Fetching from FakeStore API...');
    const response = await fetch('https://fakestoreapi.com/products?limit=25');
    
    if (!response.ok) {
      throw new Error(`FakeStore API error: ${response.status} ${response.statusText}`);
    }

    const externalProducts = await response.json();
    console.log(`✅ Fetched ${externalProducts.length} products`);

    if (!externalProducts || externalProducts.length === 0) {
      throw new Error('No products received from FakeStore API');
    }

    const formattedProducts = externalProducts.map(p => ({
      name: p.title,
      price: p.price,
      rating: p.rating?.rate || 0,
      photo: p.image,
      description: p.description,
    }));

    const result = await Product.insertMany(formattedProducts);
    clearProductListCache();
    console.log(`✅ Inserted ${result.length} products`);
    
    res.json({ 
      message: 'Database seeded successfully with 25 products!',
      count: result.length,
      sample: {
        name: result[0].name,
        price: result[0].price
      }
    });
  } catch (err) {
    console.error('❌ Seed error:', err.message);
    res.status(500).json({ 
      error: err.message,
      hint: 'Check internet connection and FakeStore API status'
    });
  }
};
