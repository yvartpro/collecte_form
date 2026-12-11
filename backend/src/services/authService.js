import { Op } from 'sequelize';
import db from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { newId, slugify } from '../utils/ids.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';
import { signAccessToken } from '../utils/jwt.js';

function safeUser(user) {
  if (!user) return null;
  const plain = user.get ? user.get({ plain: true }) : user;
  const { password_hash, ...rest } = plain;
  return rest;
}

async function uniqueOrgSlug(base) {
  const root = slugify(base) || `org-${Date.now()}`;
  let candidate = root;
  let n = 1;
  while (await db.Organization.findOne({ where: { slug: candidate } })) {
    candidate = `${root}-${n++}`;
  }
  return candidate;
}

export async function register({ first_name, last_name, email, phone, password, organization_name }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!first_name || !last_name || !normalizedEmail || !password) {
    throw new ApiError(400, 'first_name, last_name, email and password are required');
  }
  if (String(password).length < 8) {
    throw new ApiError(400, 'Password must be at least 8 characters long');
  }

  const existing = await db.User.scope('withPassword').findOne({ where: { email: normalizedEmail } });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const result = await db.sequelize.transaction(async (t) => {
    const user = await db.User.create({
      id: newId(),
      uuid: newId(),
      first_name: String(first_name).trim(),
      last_name: String(last_name).trim(),
      email: normalizedEmail,
      phone: phone ? String(phone).trim() : null,
      password_hash: await hashPassword(password),
      status: 'active',
    }, { transaction: t });

    let organization = null;
    if (organization_name && String(organization_name).trim()) {
      organization = await db.Organization.create({
        id: newId(),
        uuid: newId(),
        name: String(organization_name).trim(),
        slug: await uniqueOrgSlug(organization_name),
        description: null,
        created_by: user.id,
      }, { transaction: t });

      await db.OrganizationMember.create({
        id: newId(),
        organization_id: organization.id,
        user_id: user.id,
        role: 'owner',
        status: 'active',
        joined_at: new Date(),
      }, { transaction: t });
    }

    return { user, organization };
  });

  const token = signAccessToken({ sub: result.user.id, email: result.user.email });
  return { user: safeUser(result.user), organization: result.organization, token };
}

export async function login({ email, password }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !password) {
    throw new ApiError(400, 'email and password are required');
  }

  const user = await db.User.scope('withPassword').findOne({ where: { email: normalizedEmail } });
  if (!user) {
    throw new ApiError(401, 'Invalid email or password');
  }
  if (user.status !== 'active') {
    throw new ApiError(403, 'Account is not active');
  }

  const ok = await verifyPassword(password, user.password_hash);
  if (!ok) {
    throw new ApiError(401, 'Invalid email or password');
  }

  await user.update({ last_login_at: new Date() });
  const token = signAccessToken({ sub: user.id, email: user.email });
  return { user: safeUser(user), token };
}

export async function getMe(userId) {
  const user = await db.User.findByPk(userId);
  if (!user) throw new ApiError(404, 'User not found');
  return safeUser(user);
}

export async function listUsers({ q } = {}) {
  const where = {};
  if (q) {
    where[Op.or] = [
      { first_name: { [Op.like]: `%${q}%` } },
      { last_name: { [Op.like]: `%${q}%` } },
      { email: { [Op.like]: `%${q}%` } },
    ];
  }
  const users = await db.User.findAll({ where, order: [['created_at', 'DESC']], limit: 100 });
  return users.map(safeUser);
}
