import { useState, useEffect } from 'react';
import API_BASE_URL from '../config/api';
import { fetchProductPage, mapProduct } from '../utils/productApi';

export const useProducts = () => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchProducts = async (nextPage = 1) => {
    setLoading(true);
    try {
      const data = await fetchProductPage({ page: nextPage, limit: 24 });
      setProducts(data.products);
      setPage(data.page);
      setPages(data.pages);
      setTotal(data.total);
      setError(null);
    } catch (err) {
      setError(err.message);
      console.error("Error fetching products:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts(1);
  }, []);

  return { products, loading, error, page, pages, total, refetch: () => fetchProducts(page) };
};

export const useProduct = (id) => {
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    const fetchProduct = async () => {
      setLoading(true);
      try {
        const mongoRes = await fetch(`${API_BASE_URL}/api/products/${id}`);
        if (mongoRes.ok) {
          const data = await mongoRes.json();
          if (!cancelled) {
            setProduct(mapProduct(data));
            setError(null);
          }
          return;
        }

        const looksLikeStoreId = /^\d+$/.test(String(id));
        if (!looksLikeStoreId) {
          throw new Error('Product not found');
        }

        const fakeRes = await fetch(`https://fakestoreapi.com/products/${id}`);
        if (!fakeRes.ok) throw new Error('Product not found');
        const data = await fakeRes.json();
        if (!cancelled) {
          setProduct(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
          setProduct(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchProduct();
    return () => {
      cancelled = true;
    };
  }, [id]);

  return { product, loading, error };
};
