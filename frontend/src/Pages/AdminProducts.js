import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import ConfirmModal from '../components/ConfirmModal';
import SuccessToast from '../components/SuccessToast';
import authFetch from "../utils/authFetch";
import { fetchProductPage } from "../utils/productApi";

function AdminProducts() {
  const [products, setProducts] = useState([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [productToDelete, setProductToDelete] = useState(null);
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const fetchProducts = async (nextPage = page, nextSearch = search) => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchProductPage({
        page: nextPage,
        limit: 20,
        q: nextSearch,
        includeDisabled: true,
      });
      setProducts(data.products);
      setPages(data.pages);
      setTotal(data.total);
      setPage(data.page);
    } catch (err) {
      setError(err.message || 'Could not load products');
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts(page, search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search]);

  const handleSeed = () => {
    authFetch('/api/seed', { method: 'POST' })
      .then(res => res.json())
      .then(data => {
        if (data.error) {
          alert(data.error);
          return;
        }
        alert(data.message);
        fetchProducts(1, search);
      })
      .catch(err => alert("Seed Failed: " + err.message));
  };

  const handleDelete = (id) => {
    setProductToDelete(id);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!productToDelete || deleting) return;
    setDeleting(true);
    try {
      const res = await authFetch(`/api/products/${productToDelete}`, { method: 'DELETE' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(body.error || "Delete failed");
        return;
      }
      setShowDeleteModal(false);
      setProductToDelete(null);
      setShowSuccessToast(true);
      fetchProducts(page, search);
    } catch (err) {
      alert(err.message || "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-6 sm:py-10 px-4">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Products</h1>
            <p className="text-sm text-gray-500 mt-1">{total} in catalog</p>
          </div>
          <button 
            onClick={handleSeed}
            className="w-full sm:w-auto bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition text-sm sm:text-base"
          >
            Seed Database
          </button>
        </div>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search products"
          className="w-full mb-4 px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-indigo-500 focus:outline-none"
        />
        {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

        <div className="bg-white shadow-xl rounded-lg overflow-hidden border border-gray-100">
            <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead className="bg-gray-100 uppercase text-gray-600 text-xs sm:text-sm font-semibold">
                        <tr>
                            <th className="p-3 sm:p-4 border-b">Image</th>
                            <th className="p-3 sm:p-4 border-b">Name</th>
                            <th className="p-3 sm:p-4 border-b">Price</th>
                            <th className="p-3 sm:p-4 border-b">Rating</th>
                            <th className="p-3 sm:p-4 border-b text-center">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {loading && (
                          <tr>
                            <td colSpan="5" className="p-8 text-center text-gray-500 text-sm">Loading products...</td>
                          </tr>
                        )}
                        {!loading && Array.isArray(products) && products.map(product => (
                            <tr key={product._id} className="hover:bg-gray-50 transition">
                                <td className="p-3 sm:p-4 text-center">
                                    <img 
                                        src={
                                          product.photo || 
                                          (product.images && product.images.length > 0 ? product.images[0].url : null) ||
                                          'https://via.placeholder.com/48?text=No+Image'
                                        }
                                        alt={product.name || 'Product image'}
                                        width="48"
                                        height="48"
                                        className="w-10 h-10 sm:w-12 sm:h-12 object-cover rounded-md mx-auto bg-gray-200"
                                        onError={(e) => { e.target.src = 'https://via.placeholder.com/48?text=Error'; }}
                                    />
                                </td>
                                <td className="p-3 sm:p-4 font-medium text-gray-900 text-xs sm:text-sm">
                                  <div className="line-clamp-2 max-w-[150px] sm:max-w-xs" title={product.name}>{product.name}</div>
                                </td>
                                <td className="p-3 sm:p-4 text-green-600 font-bold text-xs sm:text-sm whitespace-nowrap">₹{Number(product.price).toFixed(2)}</td>
                                <td className="p-3 sm:p-4 text-yellow-500 font-bold text-xs sm:text-sm">{typeof product.rating === "object" ? (product.rating?.rate ?? 0) : (product.rating ?? 0)} ★</td>
                                <td className="p-3 sm:p-4 text-center">
                                  <div className="flex flex-col sm:flex-row justify-center gap-2">
                                    <NavLink 
                                        to={`/editproduct/${product._id}`}
                                        className="bg-blue-100 text-blue-600 px-3 py-1 rounded hover:bg-blue-200 transition text-xs sm:text-sm font-bold whitespace-nowrap"
                                    >
                                        Edit
                                    </NavLink>
                                    <button 
                                        onClick={() => handleDelete(product._id)}
                                        className="bg-red-100 text-red-600 px-3 py-1 rounded hover:bg-red-200 transition text-xs sm:text-sm font-bold whitespace-nowrap"
                                    >
                                        Delete
                                    </button>
                                  </div>
                                </td>
                            </tr>
                        ))}
                        {!loading && (!Array.isArray(products) || products.length === 0) && (
                            <tr>
                                <td colSpan="5" className="p-8 text-center text-gray-500 text-sm">
                                    No products found. Click "Seed Database" to load sample data.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
        {pages > 1 && (
          <div className="mt-4 flex items-center justify-center gap-3">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-4 py-2 rounded-lg bg-white border border-gray-200 font-semibold disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-sm font-semibold text-gray-700">Page {page} of {pages}</span>
            <button
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
              className="px-4 py-2 rounded-lg bg-white border border-gray-200 font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={confirmDelete}
        title="Delete Product?"
        message="Are you sure you want to delete this product? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        type="danger"
      />

      {/* Success Toast */}
      <SuccessToast
        message="Product deleted successfully!"
        isOpen={showSuccessToast}
        onClose={() => setShowSuccessToast(false)}
        duration={2000}
      />
    </div>
  );
}

export default AdminProducts;