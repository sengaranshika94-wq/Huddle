import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { signToken } from '../middleware/auth.js';

const router = Router();

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const USERNAME_ERROR = 'Username must be 3-20 characters using only letters, numbers or underscores';

router.post('/register', async (req, res) => {
  try {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || !USERNAME_RE.test(username.trim())) {
      return res.status(400).json({ error: USERNAME_ERROR });
    }
    // Passwords are secrets: reject wrong types but never trim, so existing
    // credentials keep matching exactly as they were stored.
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    const cleanUsername = username.trim();

    const exists = await User.findOne({ username: cleanUsername });
    if (exists) return res.status(409).json({ error: 'Username already taken' });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ username: cleanUsername, passwordHash });
    res.status(201).json({ token: signToken(user), user: { id: user._id, username: user.username } });
  } catch (err) {
    res.status(500).json({ error: 'Could not register' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || !USERNAME_RE.test(username.trim())) {
      return res.status(400).json({ error: USERNAME_ERROR });
    }
    if (typeof password !== 'string') {
      return res.status(400).json({ error: 'Password must be a string' });
    }

    const user = await User.findOne({ username: username.trim() });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Wrong username or password' });
    }
    res.json({ token: signToken(user), user: { id: user._id, username: user.username } });
  } catch (err) {
    res.status(500).json({ error: 'Could not log in' });
  }
});

export default router;
