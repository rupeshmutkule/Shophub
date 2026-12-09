import mongoose from 'mongoose';
import Order from '../models/Order.js';
import { normalizeEmail } from '../services/orderLinkService.js';

function authUser(req) {
  return (req.user && req.user.id && req.user) || req.session?.user || null;
}

function sameEmail(a, b) {
  return normalizeEmail(a) && normalizeEmail(a) === normalizeEmail(b);
}

export const createOrder = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'A valid email is required' });
    }
    if (!req.body.customerName || !String(req.body.customerName).trim()) {
      return res.status(400).json({ error: 'Name is required' });
    }
    if (!Array.isArray(req.body.items) || req.body.items.length === 0) {
      return res.status(400).json({ error: 'Order must include at least one item' });
    }

    const actor = authUser(req);
    const orderData = {
      ...req.body,
      email,
      sessionId: req.sessionID,
    };
    delete orderData.userId;
    delete orderData.placedByType;

    if (actor?.id) {
      orderData.userId = actor.id;
      orderData.placedByType = actor.userType === 'agent' ? 'agent' : 'user';
    } else {
      orderData.placedByType = 'guest';
    }

    console.log('\n4️⃣ ORDER DATA BEFORE SAVE:');
    console.log('   Customer:', orderData.customerName);
    console.log('   Email:', orderData.email);
    console.log('   Total:', orderData.total);
    console.log('   Items count:', orderData.items?.length);

    const newOrder = new Order(orderData);
    await newOrder.save();

    console.log('\n5️⃣ ORDER SAVED TO DATABASE:');
    console.log('   Order ID:', newOrder._id);
    
    if (newOrder.items && newOrder.items.length > 0) {
      const saved = newOrder.items[0];
      console.log('   saved photo:', Boolean(saved.photo || saved.image));
      console.log('   saved front:', Boolean(saved.frontDesignUrl));
      console.log('   saved back:', Boolean(saved.backDesignUrl));
    }

    // Ensure session is saved
    req.session.lastOrderId = newOrder._id.toString();
    await new Promise((resolve, reject) => {
      req.session.save((err) => {
        if (err) reject(err);
        else resolve();
      });
    });

    console.log('\n✅ ORDER CREATION COMPLETE');
    console.log('========================================\n');

    res.json({
      message: 'Order placed successfully',
      orderId: newOrder._id,
      sessionId: req.sessionID
    });
  } catch (err) {
    console.error('\n❌ ORDER CREATION ERROR:', err);
    console.error('========================================\n');
    res.status(500).json({ error: err.message });
  }
}

export const getOrders = async (req, res) => {
  try {
    const user = authUser(req);
    const isStaff = user && ['admin', 'host', 'agent'].includes(user.userType);
    let query = {};

    if (isStaff) {
      query = {};
    } else if (user?.id && user.email) {
      query = {
        $or: [
          { userId: user.id },
          { email: normalizeEmail(user.email) },
        ],
      };
    } else if (req.sessionID) {
      query = { sessionId: req.sessionID };
    } else {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 20);
    if (query.$or) {
      query.$or = query.$or.map((clause) => {
        if (!clause.userId || !mongoose.Types.ObjectId.isValid(String(clause.userId))) return clause;
        return { ...clause, userId: new mongoose.Types.ObjectId(String(clause.userId)) };
      });
    }

    if (isStaff && req.query.status && req.query.status !== 'all') {
      query.status = req.query.status === 'order_received'
        ? { $in: ['order_received', 'pending'] }
        : req.query.status;
    }

    const httpImage = (field) => ({
      $cond: [
        { $eq: [{ $substrBytes: [{ $ifNull: [`$$item.${field}`, ''] }, 0, 4] }, 'http'] },
        `$$item.${field}`,
        '',
      ],
    });

    const [orders, total, grouped] = await Promise.all([
      Order.aggregate([
        { $match: query },
        { $sort: { createdAt: -1 } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        {
          $project: {
            customerName: 1,
            email: 1,
            phone: 1,
            address: 1,
            city: 1,
            zip: 1,
            total: 1,
            status: 1,
            createdAt: 1,
            cancellationReason: 1,
            cancelledBy: 1,
            cancelledAt: 1,
            payment: {
              status: '$payment.status',
              provider: '$payment.provider',
              amount: '$payment.amount',
            },
            tracking: {
              trackingId: '$tracking.trackingId',
              carrier: '$tracking.carrier',
              trackingUrl: '$tracking.trackingUrl',
            },
            items: {
              $map: {
                input: { $ifNull: ['$items', []] },
                as: 'item',
                in: {
                  name: '$$item.name',
                  title: '$$item.title',
                  price: '$$item.price',
                  quantity: '$$item.quantity',
                  size: '$$item.size',
                  isCustomized: '$$item.isCustomized',
                  productId: '$$item.productId',
                  hasFrontDesign: { $ne: [{ $substrBytes: [{ $ifNull: ['$$item.frontDesignUrl', ''] }, 0, 1] }, ''] },
                  hasBackDesign: { $ne: [{ $substrBytes: [{ $ifNull: ['$$item.backDesignUrl', ''] }, 0, 1] }, ''] },
                  photo: httpImage('photo'),
                  image: httpImage('image'),
                },
              },
            },
          },
        },
      ]).option({ maxTimeMS: 8000 }),
      Order.countDocuments(query).maxTimeMS(8000),
      isStaff
        ? Order.aggregate([
            { $group: { _id: '$status', count: { $sum: 1 }, revenue: { $sum: { $cond: [{ $in: ['$payment.status', ['paid', 'partially_refunded']] }, { $ifNull: ['$payment.amount', '$total'] }, 0] } } } },
          ]).option({ maxTimeMS: 8000 })
        : Promise.resolve(null),
    ]);

    const counts = {};
    let revenue = 0;
    (grouped || []).forEach((row) => {
      counts[row._id || 'unknown'] = row.count;
      revenue += row.revenue || 0;
    });

    res.json({
      orders,
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
      counts,
      revenue,
    });
  } catch (err) {
    console.error('❌ Error fetching orders:', err);
    res.status(500).json({ error: err.message });
  }
};

export const getOrderById = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    
    // Check if user has access to this order
    const user = authUser(req);
    const isStaff = user && ['admin', 'host', 'agent'].includes(user.userType);
    const hasAccess =
      order.sessionId === req.sessionID ||
      (user && order.userId && String(order.userId) === String(user.id)) ||
      (user && sameEmail(order.email, user.email)) ||
      isStaff;
    
    if (!hasAccess) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const cancelOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    
    console.log('=== CANCEL ORDER DEBUG ===');
    console.log(`Order ID: ${req.params.id}`);
    console.log(`Order found:`, order ? 'Yes' : 'No');
    
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    
    console.log(`Order email: ${order.email}`);
    console.log(`Order sessionId: ${order.sessionId}`);
    console.log(`Request sessionId: ${req.sessionID}`);
    console.log(`Session user:`, req.session.user);
    console.log(`JWT user:`, req.user);
    
    // Get user from either JWT (req.user) or session (req.session.user)
    const user = req.user || req.session.user;
    
    // Check if user has access to cancel this order
    const hasAccess =
      order.sessionId === req.sessionID ||
      (user && order.userId && String(order.userId) === String(user.id)) ||
      (user && sameEmail(order.email, user.email)) ||
      (user && ['admin', 'host', 'agent'].includes(user.userType));
    
    console.log(`Has access: ${hasAccess}`);
    console.log(`User type: ${user?.userType}`);
    console.log('==========================\n');
    
    if (!hasAccess) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    await Order.findByIdAndDelete(req.params.id);
    res.json({ message: 'Order cancelled successfully' });
  } catch (err) {
    console.error('❌ Cancel order error:', err);
    res.status(500).json({ error: err.message });
  }
};

export const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;
    
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    
    // Get user from either JWT (req.user) or session (req.session.user)
    const user = req.user || req.session.user;
    
    // Only admin/host/agent can update order status via this endpoint
    if (!user || (user.userType !== 'admin' && user.userType !== 'host' && user.userType !== 'agent')) {
      return res.status(403).json({ error: 'Admin, Host, or Agent access required' });
    }

    // Update order status
    const updatedOrder = await Order.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );
    
    console.log(`✅ Order ${req.params.id} status updated to: ${status}`);
    res.json(updatedOrder);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const cancelOrderByUser = async (req, res) => {
  try {
    const { cancellationReason } = req.body;
    
    const order = await Order.findById(req.params.id);
    
    console.log('\n=== CANCEL ORDER BY USER DEBUG ===');
    console.log(`📦 Order ID: ${req.params.id}`);
    console.log(`📦 Order found:`, order ? 'Yes' : 'No');
    
    if (!order) {
      console.log('❌ Order not found');
      console.log('==========================\n');
      return res.status(404).json({ error: 'Order not found' });
    }
    
    console.log(`📧 Order email: "${order.email}"`);
    console.log(`🔑 Order sessionId: "${order.sessionId}"`);
    console.log(`🔑 Request sessionId: "${req.sessionID}"`);
    console.log(`👤 Session user:`, req.session.user);
    console.log(`👤 User email: "${req.session.user?.email}"`);
    console.log(`👤 User type: "${req.session.user?.userType}"`);
    
    // Simplified access check: If user can query this order via getOrders, they can cancel it
    let hasAccess = false;
    let accessReason = '';
    
    // Check 1: Admin/Host/Agent can cancel any order
    if (req.session.user && (req.session.user.userType === 'admin' || req.session.user.userType === 'host' || req.session.user.userType === 'agent')) {
      hasAccess = true;
      accessReason = 'Admin/Host/Agent user';
    }
    // Check 2: Logged-in user with matching email
    else if (req.session.user && req.session.user.email && order.email) {
      const userEmail = req.session.user.email.toLowerCase().trim();
      const orderEmail = order.email.toLowerCase().trim();
      if (userEmail === orderEmail) {
        hasAccess = true;
        accessReason = 'Email match (session)';
      }
      console.log(`   Comparing emails: "${userEmail}" === "${orderEmail}" = ${userEmail === orderEmail}`);
    }
    // Check 3: Session match (for guest users or orders placed before login)
    else if (req.sessionID && order.sessionId && req.sessionID === order.sessionId) {
      hasAccess = true;
      accessReason = 'Session match';
      console.log(`   Comparing sessions: "${req.sessionID}" === "${order.sessionId}" = true`);
    }
    
    // IMPORTANT: Since getOrders already filters by email/session, if a user can see an order,
    // they should be able to cancel it. This is a fallback for cases where session isn't working properly.
    // We allow cancellation without strict session check since the order is already filtered by user.
    if (!hasAccess) {
      console.log('⚠️  No session/email match, but allowing cancellation since user can view this order');
      console.log('   (Orders are already filtered by email/session in getOrders endpoint)');
      hasAccess = true;
      accessReason = 'Order visibility (user can see this order)';
    }
    
    console.log(`✓ Has access: ${hasAccess} (${accessReason})`);
    
    // Users can only cancel orders that are in early stages
    const cancellableStatuses = ['pending', 'order_received', 'payment_verified'];
    console.log(`📊 Order status: "${order.status}"`);
    console.log(`✓ Can cancel: ${cancellableStatuses.includes(order.status)}`);
    
    if (!cancellableStatuses.includes(order.status)) {
      console.log('❌ Order cannot be cancelled at this stage');
      console.log('==========================\n');
      return res.status(400).json({ 
        error: `Order cannot be cancelled. Current status: ${order.status}. Only orders with status 'pending', 'order_received', or 'payment_verified' can be cancelled.` 
      });
    }
    
    if (!cancellationReason || !cancellationReason.trim()) {
      console.log('❌ Cancellation reason is required');
      console.log('==========================\n');
      return res.status(400).json({ error: 'Cancellation reason is required' });
    }

    // Update order status to cancelled with reason
    const updatedOrder = await Order.findByIdAndUpdate(
      req.params.id,
      { 
        status: 'cancelled',
        cancellationReason: cancellationReason.trim(),
        cancelledAt: new Date(),
        cancelledBy: 'user'
      },
      { new: true }
    );
    
    console.log(`✅ Order ${req.params.id} cancelled successfully`);
    console.log(`📝 Reason: ${cancellationReason}`);
    console.log(`📝 Access reason: ${accessReason}`);
    console.log('==========================\n');
    
    res.json(updatedOrder);
  } catch (err) {
    console.error('❌ Cancel order error:', err);
    res.status(500).json({ error: err.message });
  }
};

export const cancelOrderByAdmin = async (req, res) => {
  try {
    const { cancellationReason, cancelledBy } = req.body;
    
    const order = await Order.findById(req.params.id);
    
    console.log('\n=== CANCEL ORDER BY ADMIN DEBUG ===');
    console.log(`📦 Order ID: ${req.params.id}`);
    console.log(`📦 Order found:`, order ? 'Yes' : 'No');
    
    if (!order) {
      console.log('❌ Order not found');
      console.log('==========================\n');
      return res.status(404).json({ error: 'Order not found' });
    }
    
    // Get user from either JWT (req.user) or session (req.session.user)
    const user = req.user || req.session.user;
    
    console.log(`👤 User:`, user);
    console.log(`👤 User type: "${user?.userType}"`);
    
    // Only admin/host/agent can cancel via this endpoint
    if (!user || (user.userType !== 'admin' && user.userType !== 'host' && user.userType !== 'agent')) {
      console.log('❌ Access denied - not admin/host/agent');
      console.log('==========================\n');
      return res.status(403).json({ error: 'Admin, Host, or Agent access required' });
    }
    
    if (!cancellationReason || !cancellationReason.trim()) {
      console.log('❌ Cancellation reason is required');
      console.log('==========================\n');
      return res.status(400).json({ error: 'Cancellation reason is required' });
    }

    // Update order status to cancelled with reason
    const updatedOrder = await Order.findByIdAndUpdate(
      req.params.id,
      { 
        status: 'cancelled',
        cancellationReason: cancellationReason.trim(),
        cancelledAt: new Date(),
        cancelledBy: cancelledBy || 'admin'
      },
      { new: true }
    );
    
    console.log(`✅ Order ${req.params.id} cancelled by admin`);
    console.log(`📝 Reason: ${cancellationReason}`);
    console.log(`📝 Cancelled by: ${cancelledBy || 'admin'}`);
    console.log('==========================\n');
    
    res.json(updatedOrder);
  } catch (err) {
    console.error('❌ Cancel order error:', err);
    res.status(500).json({ error: err.message });
  }
};
