import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { User } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos de inicio de sesión. Intenta en 15 minutos.' },
});

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Ingresa tu correo y contraseña' });
    }
    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user || !user.active) {
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }
    const ok = await bcrypt.compare(String(password), user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }
    const token = jwt.sign(
      { sub: user._id, role: user.role, tv: user.tokenVersion || 0 },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );
    return res.json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch {
    return res.status(500).json({ error: 'Error interno al iniciar sesión' });
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.get('/users', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const users = await User.find().select('-passwordHash').sort({ role: 1, name: 1 }).lean();
    res.json({ users });
  } catch {
    res.status(500).json({ error: 'No se pudieron cargar los usuarios' });
  }
});

router.post('/users', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { name, email, password, role } = req.body || {};
    if (!name || !email || !password || String(password).length < 8) {
      return res.status(400).json({
        error: 'Completa nombre, correo y contraseña (mínimo 8 caracteres)',
      });
    }
    const existing = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ error: 'Ya existe un usuario con ese correo' });
    }
    const passwordHash = await bcrypt.hash(String(password), 12);
    const user = await User.create({
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      passwordHash,
      role: ['admin', 'finanzas', 'vendedor'].includes(role) ? role : 'vendedor',
    });
    res.status(201).json({
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        active: user.active,
      },
    });
  } catch {
    res.status(500).json({ error: 'No se pudo crear el usuario' });
  }
});

router.patch('/users/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { name, role, active, password } = req.body || {};
    const update = {};
    let invalidateTokens = false;

    if (name !== undefined && String(name).trim()) update.name = String(name).trim();
    if (['admin', 'finanzas', 'vendedor'].includes(role)) update.role = role;
    if (typeof active === 'boolean') {
      update.active = active;
      if (!active) invalidateTokens = true;
    }
    if (password !== undefined && String(password).length > 0) {
      if (String(password).length < 8) {
        return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres' });
      }
      update.passwordHash = await bcrypt.hash(String(password), 12);
      invalidateTokens = true;
    }

    const mongoUpdate = invalidateTokens
      ? { $set: update, $inc: { tokenVersion: 1 } }
      : { $set: update };

    const user = await User.findByIdAndUpdate(req.params.id, mongoUpdate, { new: true })
      .select('-passwordHash')
      .lean();
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json({ user });
  } catch {
    res.status(500).json({ error: 'No se pudo actualizar el usuario' });
  }
});

export default router;
