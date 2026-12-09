import express from 'express';
import {
  getAllProducts,
  getProductsByCategory,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  seedProducts,
} from '../controllers/productController.js';
import { authenticateToken } from '../utils/jwt.js';
import { requireUserTypes } from '../middleware/rbac.js';

const router = express.Router();
const adminOnly = [authenticateToken, requireUserTypes(['admin', 'host'])];

router.get('/', authenticateToken, getAllProducts);
router.get('/category/:category', getProductsByCategory); // Must be before /:id
router.get('/:id', getProductById);
router.post('/', ...adminOnly, createProduct);
router.put('/:id', ...adminOnly, updateProduct);
router.delete('/:id', ...adminOnly, deleteProduct);
router.post('/seed', ...adminOnly, seedProducts);

export default router;
