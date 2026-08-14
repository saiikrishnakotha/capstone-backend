const bcrypt = require('bcryptjs');
const { pool } = require('./db');
const fs = require('fs');
const path = require('path');

const booksData = [
  {
    id: 1,
    title: 'The Great Gatsby',
    author: 'F. Scott Fitzgerald',
    category: 'fiction',
    brand: 'penguin',
    price: 12.99,
    rating: 4.5,
    cover: '📗',
    description: 'A story of wealth, love, and the American Dream in the 1920s.',
    deliveryDays: 3,
    relatedIds: [2, 5],
    stock: 15,
  },
  {
    id: 2,
    title: 'To Kill a Mockingbird',
    author: 'Harper Lee',
    category: 'fiction',
    brand: 'harpercollins',
    price: 10.99,
    rating: 4.8,
    cover: '📘',
    description: 'A classic exploration of racial injustice and moral growth.',
    deliveryDays: 2,
    relatedIds: [1, 3],
    stock: 20,
  },
  {
    id: 3,
    title: '1984',
    author: 'George Orwell',
    category: 'fiction',
    brand: 'penguin',
    price: 9.99,
    rating: 4.7,
    cover: '📕',
    description: 'A dystopian novel about totalitarianism and surveillance.',
    deliveryDays: 4,
    relatedIds: [4, 2],
    stock: 30,
  },
  {
    id: 4,
    title: 'Brave New World',
    author: 'Aldous Huxley',
    category: 'fiction',
    brand: 'bloomsbury',
    price: 11.49,
    rating: 4.4,
    cover: '📙',
    description: 'A futuristic society controlled by technology and conditioning.',
    deliveryDays: 5,
    relatedIds: [3, 1],
    stock: 12,
  },
  {
    id: 5,
    title: 'A Brief History of Time',
    author: 'Stephen Hawking',
    category: 'science',
    brand: 'oxford',
    price: 15.99,
    rating: 4.9,
    cover: '🔭',
    description: 'Explores cosmology, black holes, and the nature of time.',
    deliveryDays: 2,
    relatedIds: [6, 7],
    stock: 25,
  },
  {
    id: 6,
    title: 'The Selfish Gene',
    author: 'Richard Dawkins',
    category: 'science',
    brand: 'oxford',
    price: 13.49,
    rating: 4.6,
    cover: '🧬',
    description: 'Pioneering work on evolution from a gene-centric perspective.',
    deliveryDays: 3,
    relatedIds: [5, 7],
    stock: 18,
  },
  {
    id: 7,
    title: 'Sapiens',
    author: 'Yuval Noah Harari',
    category: 'history',
    brand: 'macmillan',
    price: 14.99,
    rating: 4.8,
    cover: '🌍',
    description: 'A sweeping narrative of human history from the Stone Age.',
    deliveryDays: 2,
    relatedIds: [8, 5],
    stock: 40,
  },
  {
    id: 8,
    title: 'Homo Deus',
    author: 'Yuval Noah Harari',
    category: 'history',
    brand: 'macmillan',
    price: 14.99,
    rating: 4.6,
    cover: '🚀',
    description: 'Explores the future of humanity and the rise of AI.',
    deliveryDays: 3,
    relatedIds: [7, 9],
    stock: 22,
  },
  {
    id: 9,
    title: 'Steve Jobs',
    author: 'Walter Isaacson',
    category: 'biography',
    brand: 'harpercollins',
    price: 16.99,
    rating: 4.7,
    cover: '💡',
    description: 'The definitive biography of Apple co-founder Steve Jobs.',
    deliveryDays: 4,
    relatedIds: [10, 8],
    stock: 14,
  },
  {
    id: 10,
    title: 'Elon Musk',
    author: 'Walter Isaacson',
    category: 'biography',
    brand: 'bloomsbury',
    price: 18.99,
    rating: 4.5,
    cover: '⚡',
    description: 'An in-depth look at the life and vision of Elon Musk.',
    deliveryDays: 3,
    relatedIds: [9, 7],
    stock: 28,
  },
  {
    id: 11,
    title: 'The Very Hungry Caterpillar',
    author: 'Eric Carle',
    category: 'children',
    brand: 'penguin',
    price: 6.99,
    rating: 4.9,
    cover: '🐛',
    description: 'A beloved classic about a caterpillar eating his way to a butterfly.',
    deliveryDays: 2,
    relatedIds: [12],
    stock: 50,
  },
  {
    id: 12,
    title: 'Harry Potter and the Philosopher\'s Stone',
    author: 'J.K. Rowling',
    category: 'fiction',
    brand: 'bloomsbury',
    price: 13.99,
    rating: 5.0,
    cover: '⚡',
    description: "The magical start of Harry Potter's journey at Hogwarts.",
    deliveryDays: 1,
    relatedIds: [11, 1],
    stock: 60,
  },
];

async function seed() {
  const client = await pool.connect();
  try {
    console.log('🌱 Starting database seeding...');

    // Run schema.sql
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await client.query(schemaSql);
    console.log('✅ Tables created/verified.');

    // Clear existing data (optional but good for clean seed)
    await client.query('TRUNCATE order_items, orders, books, users CASCADE;');
    console.log('🧹 Cleared existing data.');

    // Seed Demo Users
    const passwordHash = await bcrypt.hash('password', 10);
    
    // User Alice
    const resAlice = await client.query(
      `INSERT INTO users (email, password, name, gift_points, is_guest) 
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      ['alice@example.com', passwordHash, 'Alice Johnson', 250, false]
    );
    const aliceId = resAlice.rows[0].id;

    // User Bob
    await client.query(
      `INSERT INTO users (email, password, name, gift_points, is_guest) 
       VALUES ($1, $2, $3, $4, $5)`,
      ['bob@example.com', passwordHash, 'Bob Smith', 80, false]
    );
    console.log('👥 Demo users seeded.');

    // Seed Books
    for (const b of booksData) {
      await client.query(
        `INSERT INTO books (id, title, author, category, brand, price, rating, cover, description, delivery_days, related_ids, stock)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [b.id, b.title, b.author, b.category, b.brand, b.price, b.rating, b.cover, b.description, b.deliveryDays, b.relatedIds, b.stock]
      );
    }
    // Adjust books serial sequence to match inserted IDs
    await client.query(`SELECT setval('books_id_seq', (SELECT MAX(id) FROM books))`);
    console.log('📚 Books seeded.');

    // Seed some initial orders for Alice (matching orderHistory in frontend AppContext.jsx)
    const initialOrders = [
      {
        id: 'ORD-1001',
        date: '2024-12-10',
        total: 34.97,
        status: 'Delivered',
        address: '42 Baker Street, London, NW1 6XE',
        paymentMethod: 'card',
        items: [
          { title: 'The Great Gatsby', quantity: 1, price: 12.99, book_id: 1 },
          { title: '1984', quantity: 2, price: 9.99, book_id: 3 }
        ]
      },
      {
        id: 'ORD-1002',
        date: '2025-01-05',
        total: 15.99,
        status: 'Delivered',
        address: '42 Baker Street, London, NW1 6XE',
        paymentMethod: 'card',
        items: [
          { title: 'A Brief History of Time', quantity: 1, price: 15.99, book_id: 5 }
        ]
      },
      {
        id: 'ORD-1003',
        date: '2025-06-20',
        total: 28.48,
        status: 'Processing',
        address: '42 Baker Street, London, NW1 6XE',
        paymentMethod: 'card',
        items: [
          { title: 'Sapiens', quantity: 1, price: 14.99, book_id: 7 },
          { title: 'The Selfish Gene', quantity: 1, price: 13.49, book_id: 6 }
        ]
      }
    ];

    for (const ord of initialOrders) {
      await client.query(
        `INSERT INTO orders (id, user_id, order_date, total, status, address, payment_method, points_used, transaction_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [ord.id, aliceId, ord.date, ord.total, ord.status, ord.address, ord.paymentMethod, 0, 'TXN-SEED']
      );

      for (const item of ord.items) {
        await client.query(
          `INSERT INTO order_items (order_id, book_id, title, quantity, price)
           VALUES ($1, $2, $3, $4, $5)`,
          [ord.id, item.book_id, item.title, item.quantity, item.price]
        );
      }
    }
    console.log('📦 Alice\'s order history seeded.');
    console.log('🌱 Seeding completed successfully!');
  } catch (err) {
    console.error('❌ Seeding failed:', err);
  } finally {
    client.release();
    pool.end();
  }
}

seed();
