import db from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { newId } from '../utils/ids.js';
import { assertOrgRole } from './organizationService.js';

export async function createProject({ organization_id = null, name, description, objectives, status, start_date, end_date } = {}, actorUserId) {
  if (!name || !String(name).trim()) throw new ApiError(400, 'Project name is required');
  const actor = await db.User.findByPk(actorUserId);
  const memberships = await db.OrganizationMember.count({ where: { user_id: actorUserId, status: 'active' } });
  if (organization_id) await assertOrgRole(organization_id, actorUserId, ['owner', 'administrator', 'researcher']);
  else if (actor?.role !== 'admin' && memberships > 0) throw new ApiError(403, 'Choose one of your organizations for this project');

  return db.sequelize.transaction(async (t) => {
    const project = await db.Project.create({
      id: newId(),
      uuid: newId(),
      organization_id: organization_id || null,
      owner_id: actorUserId,
      name: String(name).trim(),
      description: description || null,
      objectives: objectives || null,
      status: ['draft', 'active', 'paused', 'completed', 'archived'].includes(status) ? status : 'draft',
      start_date: start_date || null,
      end_date: end_date || null,
    }, { transaction: t });

    await db.ProjectMember.create({
      id: newId(),
      project_id: project.id,
      user_id: actorUserId,
      role: 'manager',
      assigned_at: new Date(),
    }, { transaction: t });

    return project;
  });
}

async function getMembership(projectId, userId) {
  return db.ProjectMember.findOne({ where: { project_id: projectId, user_id: userId } });
}

export async function assertProjectAccess(projectId, userId, allowedRoles = null) {
  const project = await db.Project.findByPk(projectId);
  if (!project) throw new ApiError(404, 'Project not found');
  const actor = await db.User.findByPk(userId);
  if (actor?.role === 'admin') return { project, orgMember: null, projectMember: null };

  // Org owner/admin also has access.
  const orgMember = project.organization_id ? await db.OrganizationMember.findOne({
    where: { organization_id: project.organization_id, user_id: userId, status: 'active' },
  }) : null;
  const isOrgAdmin = orgMember && ['owner', 'administrator'].includes(orgMember.role);
  const projectMember = await getMembership(projectId, userId);

  if (!orgMember && !projectMember && project.owner_id !== userId) throw new ApiError(403, 'You do not have access to this project');

  if (allowedRoles) {
    const allowed = new Set(allowedRoles);
    const projectRoleOk = projectMember && allowed.has(projectMember.role);
    const orgRoleOk = isOrgAdmin && (allowed.has('manager') || allowed.has('researcher'));
    if (!projectRoleOk && !orgRoleOk) {
      // allow org admins/managers broadly for management actions
      if (!(isOrgAdmin && allowedRoles.some((r) => ['manager', 'researcher'].includes(r)))) {
        throw new ApiError(403, 'Insufficient project permissions');
      }
    }
  }

  return { project, orgMember, projectMember };
}

export async function listProjectsForUser(userId, { organization_id } = {}) {
  const actor = await db.User.findByPk(userId);
  if (actor?.role === 'admin') {
    const where = organization_id ? { organization_id } : {};
    return db.Project.findAll({ where, order: [['created_at', 'DESC']], include: [{ model: db.Organization, as: 'organization', attributes: ['id', 'name', 'slug'] }] });
  }
  // Projects where user is a project member or an org member.
  const orgMemberships = await db.OrganizationMember.findAll({
    where: { user_id: userId, status: 'active' },
    attributes: ['organization_id', 'role'],
  });
  const orgIds = orgMemberships.map((m) => m.organization_id);

  const projectMemberships = await db.ProjectMember.findAll({ where: { user_id: userId }, attributes: ['project_id'] });
  const projectIds = projectMemberships.map((m) => m.project_id);

  const where = {};
  if (organization_id) {
    // ensure user belongs to org
    if (!orgIds.includes(organization_id)) throw new ApiError(403, 'You do not have access to this organization');
    where.organization_id = organization_id;
  } else {
    const { Op } = db.Sequelize;
    where[Op.or] = [
      { id: projectIds.length ? projectIds : '__none__' },
      { organization_id: orgIds.length ? orgIds : '__none__' },
      ...(orgIds.length === 0 ? [{ owner_id: userId, organization_id: null }] : []),
    ];
  }

  return db.Project.findAll({
    where,
    order: [['created_at', 'DESC']],
    include: [{ model: db.Organization, as: 'organization', attributes: ['id', 'name', 'slug'] }],
  });
}

export async function getProject(projectId, userId) {
  const { project } = await assertProjectAccess(projectId, userId);
  return db.Project.findByPk(project.id, {
    include: [
      { model: db.Organization, as: 'organization', attributes: ['id', 'name', 'slug'] },
      { model: db.ProjectMember, as: 'members', include: [{ model: db.User, as: 'user', attributes: ['id', 'uuid', 'first_name', 'last_name', 'email'] }] },
    ],
  });
}

export async function updateProject(projectId, userId, payload) {
  const { project } = await assertProjectAccess(projectId, userId, ['manager', 'researcher']);
  const allowed = ['name', 'description', 'objectives', 'status', 'start_date', 'end_date'];
  const updates = {};
  for (const k of allowed) {
    if (payload[k] !== undefined) updates[k] = payload[k];
  }
  if (updates.name !== undefined && !String(updates.name).trim()) throw new ApiError(400, 'Project name cannot be empty');
  if (updates.status && !['draft', 'active', 'paused', 'completed', 'archived'].includes(updates.status)) {
    throw new ApiError(400, 'Invalid project status');
  }
  await project.update(updates);
  return project;
}

export async function addProjectMember(projectId, actorUserId, { user_id, email, role }) {
  const { project } = await assertProjectAccess(projectId, actorUserId, ['manager', 'researcher']);

  let user = null;
  if (user_id) user = await db.User.findByPk(user_id);
  if (!user && email) user = await db.User.findOne({ where: { email: String(email).trim().toLowerCase() } });
  if (!user) throw new ApiError(404, 'User not found');

  // Ensure target is in the same org (or add them as investigator member).
  const orgMember = project.organization_id ? await db.OrganizationMember.findOne({ where: { organization_id: project.organization_id, user_id: user.id } }) : null;
  if (project.organization_id && !orgMember) {
    await db.OrganizationMember.create({
      id: newId(),
      organization_id: project.organization_id,
      user_id: user.id,
      role: 'investigator',
      status: 'active',
      joined_at: new Date(),
    });
  }

  const targetRole = ['manager', 'researcher', 'investigator'].includes(role) ? role : 'investigator';
  const [member, created] = await db.ProjectMember.findOrCreate({
    where: { project_id: projectId, user_id: user.id },
    defaults: { id: newId(), project_id: projectId, user_id: user.id, role: targetRole, assigned_at: new Date() },
  });
  if (!created) await member.update({ role: targetRole });
  return member;
}

export async function listProjectMembers(projectId, actorUserId) {
  await assertProjectAccess(projectId, actorUserId);
  return db.ProjectMember.findAll({
    where: { project_id: projectId },
    include: [{ model: db.User, as: 'user', attributes: ['id', 'uuid', 'first_name', 'last_name', 'email'] }],
    order: [['created_at', 'ASC']],
  });
}
