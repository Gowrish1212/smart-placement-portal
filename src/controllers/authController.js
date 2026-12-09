const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

// Register a new user (Student or Recruiter)
exports.register = async (req, res) => {
  const { name, email, password, role, extraData } = req.body;

  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: 'All fields are required.' });
  }

  if (!['student', 'recruiter'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role for public registration.' });
  }

  try {
    const existing = await db.query('SELECT id FROM users WHERE email = $1', [email.trim().toLowerCase()]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Email already registered.' });
    }

    if (role === 'student' && extraData?.rollNumber) {
      const existingRoll = await db.query(
        'SELECT id FROM students WHERE LOWER(roll_number) = LOWER($1)',
        [extraData.rollNumber.trim()]
      );
      if (existingRoll.rows.length > 0) {
        return res.status(400).json({ error: 'Roll number / USN already registered.' });
      }
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const userResult = await db.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role',
      [name.trim(), email.trim().toLowerCase(), passwordHash, role]
    );

    const newUser = userResult.rows[0];

    if (role === 'student') {
      const { rollNumber, department, cgpa } = extraData || {};
      await db.query(
        'INSERT INTO students (user_id, roll_number, department, cgpa) VALUES ($1, $2, $3, $4)',
        [
          newUser.id,
          rollNumber ? rollNumber.trim().toUpperCase() : null,
          department || 'BCA - Cloud Computing',
          parseFloat(cgpa) || 0.0
        ]
      );
    } else if (role === 'recruiter') {
      const { companyName, industry, website } = extraData || {};
      await db.query(
        'INSERT INTO companies (user_id, company_name, industry, website) VALUES ($1, $2, $3, $4)',
        [newUser.id, companyName || name.trim(), industry || 'Technology', website || null]
      );
    }

    res.status(201).json({ success: true, message: 'User registered successfully', user: newUser });
  } catch (error) {
    console.error('Registration Error:', error.message);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
};

// Login user and return JWT
exports.login = async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required.' });
  }

  try {
    const result = await db.query('SELECT * FROM users WHERE email = $1', [email.trim().toLowerCase()]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const token = jwt.sign(
      { id: user.id, name: user.name, email: user.email, role: user.role },
      process.env.JWT_SECRET || 'dev_placement_secret_key_2026',
      { expiresIn: '12h' }
    );

    res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    console.error('Login Error:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
};