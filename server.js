const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const db = require('./db');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'bookhaven_super_secret_jwt_key';

// Middleware
app.use(cors());
app.use(express.json());

// ── Auth Middleware ──────────────────────────────────────────────────────────
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: 'Access token required' });

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
    req.user = decoded;
    next();
  });
};

// Helper to sign JWT
const generateAccessToken = (user) => {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, isGuest: user.is_guest },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
};

// ── API ROUTES ───────────────────────────────────────────────────────────────

// 1. GET ALL BOOKS WITH DYNAMIC FILTERS & SEARCH
app.get('/api/books', async (req, res) => {
  try {
    const { category, brand, search, rating } = req.query;
    let queryText = 'SELECT * FROM books WHERE 1=1';
    const params = [];
    let paramIndex = 1;

    if (category) {
      queryText += ` AND category = $${paramIndex}`;
      params.push(category);
      paramIndex++;
    }

    if (brand) {
      queryText += ` AND brand = $${paramIndex}`;
      params.push(brand);
      paramIndex++;
    }

    if (rating) {
      queryText += ` AND rating >= $${paramIndex}`;
      params.push(parseFloat(rating));
      paramIndex++;
    }

    if (search) {
      queryText += ` AND (title ILIKE $${paramIndex} OR author ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    queryText += ' ORDER BY id ASC';

    const { rows } = await db.query(queryText, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// 2. GET BOOK BY ID WITH RELATED BOOKS
app.get('/api/books/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await db.query('SELECT * FROM books WHERE id = $1', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Book not found' });
    }

    const book = rows[0];
    let related = [];
    if (book.related_ids && book.related_ids.length > 0) {
      const relatedRes = await db.query(
        'SELECT * FROM books WHERE id = ANY($1)',
        [book.related_ids]
      );
      related = relatedRes.rows;
    }

    res.json({ ...book, related });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// 3. USER REGISTER
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name } = req.body;
    if (!email || !password || !name) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Check if user already exists
    const checkUser = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (checkUser.rows.length > 0) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const { rows } = await db.query(
      'INSERT INTO users (email, password, name, gift_points, is_guest) VALUES ($1, $2, $3, $4, $5) RETURNING id, email, name, gift_points, is_guest',
      [email, passwordHash, name, 0, false]
    );

    const user = rows[0];
    const token = generateAccessToken(user);
    res.status(201).json({ user, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// 4. USER LOGIN
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Missing email or password' });
    }

    const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = rows[0];
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Clean user object before sending (no password)
    const cleanedUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      giftPoints: user.gift_points,
      isGuest: user.is_guest,
    };

    const token = generateAccessToken(cleanedUser);
    res.json({ user: cleanedUser, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// 5. GUEST LOGIN
app.post('/api/auth/guest', async (req, res) => {
  try {
    const guestEmail = `guest_${Date.now()}@bookhaven.com`;
    const dummyPassword = Math.random().toString(36);
    const passwordHash = await bcrypt.hash(dummyPassword, 10);

    const { rows } = await db.query(
      'INSERT INTO users (email, password, name, gift_points, is_guest) VALUES ($1, $2, $3, $4, $5) RETURNING id, email, name, gift_points, is_guest',
      [guestEmail, passwordHash, 'Guest User', 0, true]
    );

    const user = rows[0];
    const token = generateAccessToken(user);
    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        giftPoints: user.gift_points,
        isGuest: user.is_guest,
      },
      token,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// 6. GET CURRENT LOGGED IN USER PROFILE
app.get('/api/auth/profile', authenticateToken, async (req, res) => {
  try {
    const { rows } = await db.query('SELECT id, email, name, gift_points as "giftPoints", is_guest as "isGuest" FROM users WHERE id = $1', [req.user.id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// 7. GET ALL ORDERS FOR CURRENT USER
app.get('/api/orders', authenticateToken, async (req, res) => {
  try {
    const { rows: orders } = await db.query(
      `SELECT id, order_date as "date", total, status, address, payment_method as "paymentMethod", points_used as "pointsUsed", transaction_id as "transactionId" 
       FROM orders WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.user.id]
    );

    // Fetch items for each order
    for (let order of orders) {
      const { rows: items } = await db.query(
        'SELECT book_id as "bookId", title, quantity, price FROM order_items WHERE order_id = $1',
        [order.id]
      );
      order.items = items.map(i => i.title); // match frontend expectations of order history list
    }

    res.json(orders);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// 8. PLACE ORDER
app.post('/api/orders', authenticateToken, async (req, res) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { items, total, address, paymentMethod, pointsUsed, transactionId } = req.body;

    // Check inventory and parse items (items in req.body are [{ bookId, qty }])
    const orderId = `ORD-${Date.now()}`;

    // Place the order main row
    await client.query(
      `INSERT INTO orders (id, user_id, total, address, payment_method, points_used, transaction_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [orderId, req.user.id, total, address, paymentMethod, pointsUsed || 0, transactionId]
    );

    // Record items & update book stocks
    for (let i of items) {
      // i.bookId, i.qty, i.price
      const bookRes = await client.query('SELECT * FROM books WHERE id = $1', [i.bookId]);
      if (bookRes.rows.length === 0) {
        throw new Error(`Book with ID ${i.bookId} not found`);
      }

      const book = bookRes.rows[0];
      if (book.stock < i.qty) {
        throw new Error(`Insufficient stock for "${book.title}". Available: ${book.stock}, Requested: ${i.qty}`);
      }

      // Deduct stock
      await client.query('UPDATE books SET stock = stock - $1 WHERE id = $2', [i.qty, i.bookId]);

      // Insert order item
      await client.query(
        `INSERT INTO order_items (order_id, book_id, title, quantity, price)
         VALUES ($1, $2, $3, $4, $5)`,
        [orderId, i.bookId, book.title, i.qty, i.price]
      );
    }

    // Deduct user points if points were used
    if (pointsUsed && pointsUsed > 0) {
      await client.query(
        'UPDATE users SET gift_points = gift_points - $1 WHERE id = $2',
        [pointsUsed, req.user.id]
      );
    }

    // Award guest or member gift points for purchasing! (e.g. 10% of total as points)
    const earnedPoints = Math.floor(total);
    if (earnedPoints > 0) {
      await client.query(
        'UPDATE users SET gift_points = gift_points + $1 WHERE id = $2',
        [earnedPoints, req.user.id]
      );
    }

    await client.query('COMMIT');

    // Fetch final created order to return
    const orderRes = await client.query('SELECT * FROM orders WHERE id = $1', [orderId]);
    const cleanOrder = orderRes.rows[0];

    res.status(201).json({
      id: cleanOrder.id,
      date: cleanOrder.order_date.toISOString().split('T')[0],
      total: parseFloat(cleanOrder.total),
      status: cleanOrder.status,
      items: items.map(i => i.title),
      pointsUsed: cleanOrder.points_used,
      pointsEarned: earnedPoints,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(400).json({ error: err.message || 'Database error during transaction' });
  } finally {
    client.release();
  }
});

// 9. CANCEL ORDER
app.post('/api/orders/:id/cancel', authenticateToken, async (req, res) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { id } = req.params;

    const orderRes = await client.query('SELECT * FROM orders WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    if (orderRes.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const order = orderRes.rows[0];
    if (order.status === 'Cancelled') {
      return res.status(400).json({ error: 'Order is already cancelled' });
    }

    // Restore stock of items
    const { rows: items } = await client.query('SELECT * FROM order_items WHERE order_id = $1', [id]);
    for (let item of items) {
      await client.query('UPDATE books SET stock = stock + $1 WHERE id = $2', [item.quantity, item.book_id]);
    }

    // refund points if used
    if (order.points_used > 0) {
      await client.query('UPDATE users SET gift_points = gift_points + $1 WHERE id = $2', [order.points_used, req.user.id]);
    }

    // Cancel order status
    await client.query("UPDATE orders SET status = 'Cancelled' WHERE id = $1", [id]);

    await client.query('COMMIT');
    res.json({ message: 'Order cancelled and stock restored successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  } finally {
    client.release();
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`🚀 BookHaven Backend Server running on port ${PORT}`);
});
