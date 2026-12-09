import API_BASE_URL from '../config/api';

export function mapProduct(p) {
  const imageUrl =
    p.photo ||
    (p.images && p.images.length > 0
      ? typeof p.images[0] === 'string'
        ? p.images[0]
        : p.images[0].url
      : null) ||
    p.image ||
    '';

  const rating =
    typeof p.rating === 'object' && p.rating
      ? p.rating
      : { rate: Number(p.rating) || 0, count: 0 };

  return {
    ...p,
    id: p._id || p.id,
    _id: p._id || p.id,
    title: p.name || p.title,
    name: p.name || p.title,
    image: imageUrl,
    photo: imageUrl || p.photo,
    price: p.price ?? p.pricing?.basePrice ?? 0,
    rating,
    category: p.category || 'others',
    isMongoProduct: Boolean(p._id),
  };
}

export async function fetchProductPage({
  page = 1,
  limit = 24,
  category,
  q,
  sort,
  includeDisabled = false,
} = {}) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  if (category && category !== 'all') params.set('category', category);
  if (q) params.set('q', q);
  if (sort) params.set('sort', sort);
  if (includeDisabled) params.set('includeDisabled', '1');

  const headers = {};
  if (includeDisabled) {
    const token = localStorage.getItem('token');
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}/api/products?${params.toString()}`, {
    credentials: 'include',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load products');
  }

  if (Array.isArray(data)) {
    return { products: data.map(mapProduct), page: 1, pages: 1, total: data.length };
  }

  return {
    products: (data.products || []).map(mapProduct),
    page: data.page || page,
    pages: data.pages || 1,
    total: data.total || 0,
  };
}
