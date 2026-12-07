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
    const token = jwt.sign({ sub: user._id, role: user.role }, process.env.JWT_SECRET, {
      expiresIn: '7d',
    });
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

router.get('/users', requireAuth, async (req, res) => {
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
    if (!name || !email || !password || String(password).length < 6) {
      return res.status(400).json({
        error: 'Completa nombre, correo y contraseña (mínimo 6 caracteres)',
      });
    }
    const existing = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ error: 'Ya existe un usuario con ese correo' });
    }
    const passwordHash = await bcrypt.hash(String(password), 10);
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
    const { name, role, active } = req.body || {};
    const update = {};
    if (name !== undefined) update.name = String(name).trim();
    if (['admin', 'finanzas', 'vendedor'].includes(role)) update.role = role;
    if (typeof active === 'boolean') update.active = active;

    const user = await User.findByIdAndUpdate(req.params.id, update, { new: true })
      .select('-passwordHash')
      .lean();
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json({ user });
  } catch {
    res.status(500).json({ error: 'No se pudo actualizar el usuario' });
  }
});

export default router;
