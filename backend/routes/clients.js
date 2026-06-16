import express from 'express';
import Client from '../models/Client.js';
import verifyToken from '../middleware/auth.js';

const router = express.Router();
const getUserId = (req) => {
  const u = req.user?.user || req.user?.result;
  return u?._id;
};

// ── GET /api/clients ───────────────────────────────────────────────────────
// Supports: ?page=1&limit=20&search=john
router.get('/', verifyToken, async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ message: 'User not identified' });

    const { search } = req.query;

    // ── Pagination params ──
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, parseInt(req.query.limit) || 12); // 12 clients per page
    const skip = (page - 1) * limit;

    const query = { userId };
    if (search && search.trim()) {
      // Escape regex special chars — prevents crash on inputs like "john+"
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = { $regex: escaped, $options: 'i' };
      query.$or = [
        { name: regex },
        { email: regex },
        { company: regex },
        { phone: regex },
        { address: regex },
      ];
    }

    const total = await Client.countDocuments(query);

    const clients = await Client.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    res.json({
      data: clients,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    });
  } catch (err) {
    console.error('Get clients error:', err);
    res.status(500).json({ message: 'Failed to fetch clients', error: err.message });
  }
});

// ── POST /api/clients ──────────────────────────────────────────────────────
router.post('/', verifyToken, async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ message: 'User not identified' });
    const { name, email, phone, address, company, notes } = req.body;
    if (!name?.trim()) return res.status(400).json({ message: 'Client name is required' });
    if (!email?.trim()) return res.status(400).json({ message: 'Client email is required' });
    const client = new Client({ userId, name: name.trim(), email: email.trim().toLowerCase(), phone, address, company, notes });
    const saved = await client.save();
    res.status(201).json(saved);
  } catch (err) {
    console.error('Create client error:', err);
    res.status(500).json({ message: 'Failed to create client', error: err.message });
  }
});

// ── GET /api/clients/:id ───────────────────────────────────────────────────
router.get('/:id', verifyToken, async (req, res) => {
  try {
    const client = await Client.findOne({ _id: req.params.id, userId: getUserId(req) });
    if (!client) return res.status(404).json({ message: 'Client not found' });
    res.json(client);
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch client', error: err.message });
  }
});

// ── PUT /api/clients/:id ───────────────────────────────────────────────────
router.put('/:id', verifyToken, async (req, res) => {
  try {
    const { name, email, phone, address, company, notes } = req.body;
    const updated = await Client.findOneAndUpdate(
      { _id: req.params.id, userId: getUserId(req) },
      { $set: { name, email, phone, address, company, notes } },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: 'Client not found' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: 'Failed to update client', error: err.message });
  }
});

// ── DELETE /api/clients/:id ────────────────────────────────────────────────
router.delete('/:id', verifyToken, async (req, res) => {
  try {
    const deleted = await Client.findOneAndDelete({ _id: req.params.id, userId: getUserId(req) });
    if (!deleted) return res.status(404).json({ message: 'Client not found' });
    res.json({ message: 'Client deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete client', error: err.message });
  }
});

export default router;
