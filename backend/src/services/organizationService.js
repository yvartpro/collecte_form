import { Op } from 'sequelize';
import db from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { newId, slugify } from '../utils/ids.js';

async function uniqueSlug(base) {
  const root = slugify(base) || `org-${Date.now()}`;
  let candidate = root;
  let n = 1;
  while (await db.Organization.findOne({ where: { slug: candidate } })) {
    candidate = `${root}-${n++}`;
  }
  return candidate;
}

export async function createOrganization({ name, description }, actorUserId) {
  if (!name || !String(name).trim()) throw new ApiError(400, 'Organization name is required');
  return db.sequelize.transaction(async (t) => {
    const org = await db.Organization.create({
      id: newId(),
      uuid: newId(),
      name: String(name).trim(),
      slug: await uniqueSlug(name),
      description: description ? String(description).trim() : null,
      created_by: actorUserId,
    }, { transaction: t });

    await db.OrganizationMember.create({
      id: newId(),
      organization_id: org.id,
      user_id: actorUserId,
      role: 'owner',
      status: 'active',
      joined_at: new Date(),
    }, { transaction: t });

    return org;
  });
}

export async function listOrganizationsForUser(userId) {
  const user = await db.User.findByPk(userId);
  if (user?.role === 'admin') {
    const orgs = await db.Organization.findAll({ order: [['created_at', 'DESC']] });
    return orgs.map((org) => ({ ...org.toJSON(), membership: { role: 'administrator', status: 'active' } }));
  }
  const memberships = await db.OrganizationMember.findAll({
    where: { user_id: userId, status: 'active' },
    include: [{ model: db.Organization, as: 'organization' }],
    order: [['created_at', 'DESC']],
  });
  return memberships.map((m) => ({
    ...m.organization.toJSON(),
    membership: { id: m.id, role: m.role, status: m.status },
  }));
}

export async function getOrganizationForUser(orgId, userId) {
  const org = await db.Organization.findByPk(orgId, {
    include: [
      { model: db.OrganizationMember, as: 'members', include: [{ model: db.User, as: 'user', attributes: ['id', 'uuid', 'first_name', 'last_name', 'email'] }] },
    ],
  });
  if (!org) throw new ApiError(404, 'Organization not found');
  const user = await db.User.findByPk(userId);
  if (user?.role === 'admin') return { org, membership: { role: 'administrator', status: 'active' } };
  const membership = org.members.find((m) => m.user_id === userId && m.status === 'active');
  if (!membership) throw new ApiError(403, 'You do not have access to this organization');
  return { org, membership };
}

export async function assertOrgRole(orgId, userId, allowedRoles) {
  const user = await db.User.findByPk(userId);
  if (user?.role === 'admin') return { role: 'administrator', status: 'active' };
  const member = await db.OrganizationMember.findOne({
    where: { organization_id: orgId, user_id: userId, status: 'active' },
  });
  if (!member) throw new ApiError(403, 'You do not have access to this organization');
  if (allowedRoles && !allowedRoles.includes(member.role)) {
    throw new ApiError(403, 'Insufficient organization permissions');
  }
  return member;
}

export async function addMember(orgId, actorUserId, { user_id, email, role }) {
  await assertOrgRole(orgId, actorUserId, ['owner', 'administrator']);
  const targetRole = ['owner', 'administrator', 'researcher', 'investigator'].includes(role) ? role : 'investigator';

  let user = null;
  if (user_id) user = await db.User.findByPk(user_id);
  if (!user && email) user = await db.User.findOne({ where: { email: String(email).trim().toLowerCase() } });
  if (!user) throw new ApiError(404, 'User not found. The user must register before being added.');

  const [member, created] = await db.OrganizationMember.findOrCreate({
    where: { organization_id: orgId, user_id: user.id },
    defaults: {
      id: newId(),
      organization_id: orgId,
      user_id: user.id,
      role: targetRole,
      status: 'active',
      joined_at: new Date(),
    },
  });
  if (!created) {
    await member.update({ role: targetRole, status: 'active', joined_at: member.joined_at || new Date() });
  }
  return member;
}

export async function listMembers(orgId, actorUserId) {
  await assertOrgRole(orgId, actorUserId, ['owner', 'administrator', 'researcher', 'investigator']);
  return db.OrganizationMember.findAll({
    where: { organization_id: orgId },
    include: [{ model: db.User, as: 'user', attributes: ['id', 'uuid', 'first_name', 'last_name', 'email', 'phone', 'status'] }],
    order: [['created_at', 'ASC']],
  });
}
