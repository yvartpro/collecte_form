'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const { DataTypes } = Sequelize;

    // --- users ---
    await queryInterface.createTable('users', {
      id: { type: DataTypes.CHAR(36), allowNull: false, primaryKey: true },
      uuid: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      first_name: { type: DataTypes.STRING(100), allowNull: false },
      last_name: { type: DataTypes.STRING(100), allowNull: false },
      email: { type: DataTypes.STRING(190), allowNull: false, unique: true },
      phone: { type: DataTypes.STRING(40), allowNull: true },
      password_hash: { type: DataTypes.STRING(255), allowNull: false },
      status: { type: DataTypes.ENUM('active', 'inactive', 'suspended'), allowNull: false, defaultValue: 'active' },
      email_verified_at: { type: DataTypes.DATE, allowNull: true },
      last_login_at: { type: DataTypes.DATE, allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('users', ['email'], { unique: true, name: 'users_email_uq' });
    await queryInterface.addIndex('users', ['uuid'], { unique: true, name: 'users_uuid_uq' });

    // --- organizations ---
    await queryInterface.createTable('organizations', {
      id: { type: DataTypes.CHAR(36), allowNull: false, primaryKey: true },
      uuid: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      name: { type: DataTypes.STRING(200), allowNull: false },
      slug: { type: DataTypes.STRING(200), allowNull: false, unique: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      created_by: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('organizations', ['slug'], { unique: true, name: 'organizations_slug_uq' });
    await queryInterface.addIndex('organizations', ['created_by'], { name: 'organizations_created_by_idx' });

    // --- organization_members ---
    await queryInterface.createTable('organization_members', {
      id: { type: DataTypes.CHAR(36), allowNull: false, primaryKey: true },
      organization_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'organizations', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      user_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      role: { type: DataTypes.ENUM('owner', 'administrator', 'researcher', 'investigator'), allowNull: false, defaultValue: 'investigator' },
      status: { type: DataTypes.ENUM('active', 'invited', 'suspended'), allowNull: false, defaultValue: 'active' },
      joined_at: { type: DataTypes.DATE, allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('organization_members', ['organization_id', 'user_id'], { unique: true, name: 'org_members_org_user_uq' });
    await queryInterface.addIndex('organization_members', ['user_id'], { name: 'org_members_user_idx' });
    await queryInterface.addIndex('organization_members', ['organization_id', 'role'], { name: 'org_members_org_role_idx' });

    // --- projects ---
    await queryInterface.createTable('projects', {
      id: { type: DataTypes.CHAR(36), allowNull: false, primaryKey: true },
      uuid: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      organization_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'organizations', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      owner_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      name: { type: DataTypes.STRING(200), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      objectives: { type: DataTypes.TEXT, allowNull: true },
      status: { type: DataTypes.ENUM('draft', 'active', 'paused', 'completed', 'archived'), allowNull: false, defaultValue: 'draft' },
      start_date: { type: DataTypes.DATEONLY, allowNull: true },
      end_date: { type: DataTypes.DATEONLY, allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('projects', ['organization_id'], { name: 'projects_org_idx' });
    await queryInterface.addIndex('projects', ['owner_id'], { name: 'projects_owner_idx' });
    await queryInterface.addIndex('projects', ['status'], { name: 'projects_status_idx' });

    // --- project_members ---
    await queryInterface.createTable('project_members', {
      id: { type: DataTypes.CHAR(36), allowNull: false, primaryKey: true },
      project_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'projects', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      user_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      role: { type: DataTypes.ENUM('manager', 'researcher', 'investigator'), allowNull: false, defaultValue: 'investigator' },
      assigned_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('project_members', ['project_id', 'user_id'], { unique: true, name: 'project_members_project_user_uq' });
    await queryInterface.addIndex('project_members', ['user_id'], { name: 'project_members_user_idx' });

    // --- forms ---
    await queryInterface.createTable('forms', {
      id: { type: DataTypes.CHAR(36), allowNull: false, primaryKey: true },
      uuid: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      project_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'projects', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      created_by: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      title: { type: DataTypes.STRING(255), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      status: { type: DataTypes.ENUM('draft', 'published', 'archived'), allowNull: false, defaultValue: 'draft' },
      latest_version_id: { type: DataTypes.CHAR(36), allowNull: true },
      published_version_id: { type: DataTypes.CHAR(36), allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('forms', ['project_id'], { name: 'forms_project_idx' });
    await queryInterface.addIndex('forms', ['status'], { name: 'forms_status_idx' });

    // --- form_versions ---
    await queryInterface.createTable('form_versions', {
      id: { type: DataTypes.CHAR(36), allowNull: false, primaryKey: true },
      uuid: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      form_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'forms', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      version_number: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      status: { type: DataTypes.ENUM('draft', 'published', 'archived'), allowNull: false, defaultValue: 'draft' },
      definition: { type: DataTypes.JSON, allowNull: false },
      checksum: { type: DataTypes.STRING(128), allowNull: true },
      published_at: { type: DataTypes.DATE, allowNull: true },
      created_by: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('form_versions', ['form_id', 'version_number'], { unique: true, name: 'form_versions_form_version_uq' });
    await queryInterface.addIndex('form_versions', ['form_id', 'status'], { name: 'form_versions_form_status_idx' });

    // add FKs from forms to form_versions now that form_versions exists
    await queryInterface.addConstraint('forms', {
      fields: ['latest_version_id'],
      type: 'foreign key',
      name: 'forms_latest_version_fk',
      references: { table: 'form_versions', field: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });
    await queryInterface.addConstraint('forms', {
      fields: ['published_version_id'],
      type: 'foreign key',
      name: 'forms_published_version_fk',
      references: { table: 'form_versions', field: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });

    // --- project_form_assignments ---
    await queryInterface.createTable('project_form_assignments', {
      id: { type: DataTypes.CHAR(36), allowNull: false, primaryKey: true },
      project_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'projects', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      form_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'forms', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      user_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      assigned_by: {
        type: DataTypes.CHAR(36),
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('project_form_assignments', ['project_id', 'form_id', 'user_id'], { unique: true, name: 'pfa_project_form_user_uq' });
    await queryInterface.addIndex('project_form_assignments', ['user_id'], { name: 'pfa_user_idx' });

    // --- devices ---
    await queryInterface.createTable('devices', {
      id: { type: DataTypes.CHAR(36), allowNull: false, primaryKey: true },
      uuid: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      user_id: {
        type: DataTypes.CHAR(36),
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      label: { type: DataTypes.STRING(200), allowNull: true },
      platform: { type: DataTypes.STRING(100), allowNull: true },
      last_seen_at: { type: DataTypes.DATE, allowNull: true },
      metadata: { type: DataTypes.JSON, allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('devices', ['user_id'], { name: 'devices_user_idx' });

    // --- submissions ---
    await queryInterface.createTable('submissions', {
      id: { type: DataTypes.CHAR(36), allowNull: false, primaryKey: true },
      // client-generated UUID for idempotent sync
      client_submission_id: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      project_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'projects', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      form_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'forms', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      form_version_id: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'form_versions', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      submitted_by: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      device_id: {
        type: DataTypes.CHAR(36),
        allowNull: true,
        references: { model: 'devices', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      answers: { type: DataTypes.JSON, allowNull: false },
      status: { type: DataTypes.ENUM('draft', 'submitted', 'validated', 'rejected'), allowNull: false, defaultValue: 'submitted' },
      collected_at: { type: DataTypes.DATE, allowNull: true },
      submitted_at: { type: DataTypes.DATE, allowNull: true },
      synced_at: { type: DataTypes.DATE, allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('submissions', ['client_submission_id'], { unique: true, name: 'submissions_client_uuid_uq' });
    await queryInterface.addIndex('submissions', ['project_id'], { name: 'submissions_project_idx' });
    await queryInterface.addIndex('submissions', ['form_id'], { name: 'submissions_form_idx' });
    await queryInterface.addIndex('submissions', ['form_version_id'], { name: 'submissions_form_version_idx' });
    await queryInterface.addIndex('submissions', ['submitted_by'], { name: 'submissions_submitted_by_idx' });
    await queryInterface.addIndex('submissions', ['status'], { name: 'submissions_status_idx' });

    // --- sync_logs ---
    await queryInterface.createTable('sync_logs', {
      id: { type: DataTypes.CHAR(36), allowNull: false, primaryKey: true },
      user_id: {
        type: DataTypes.CHAR(36),
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      device_id: {
        type: DataTypes.CHAR(36),
        allowNull: true,
        references: { model: 'devices', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      direction: { type: DataTypes.ENUM('push', 'pull'), allowNull: false },
      status: { type: DataTypes.ENUM('success', 'partial', 'failed'), allowNull: false },
      summary: { type: DataTypes.JSON, allowNull: true },
      error_message: { type: DataTypes.TEXT, allowNull: true },
      started_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      finished_at: { type: DataTypes.DATE, allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('sync_logs', ['user_id'], { name: 'sync_logs_user_idx' });
    await queryInterface.addIndex('sync_logs', ['device_id'], { name: 'sync_logs_device_idx' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('sync_logs');
    await queryInterface.dropTable('submissions');
    await queryInterface.dropTable('devices');
    await queryInterface.dropTable('project_form_assignments');
    await queryInterface.removeConstraint('forms', 'forms_published_version_fk');
    await queryInterface.removeConstraint('forms', 'forms_latest_version_fk');
    await queryInterface.dropTable('form_versions');
    await queryInterface.dropTable('forms');
    await queryInterface.dropTable('project_members');
    await queryInterface.dropTable('projects');
    await queryInterface.dropTable('organization_members');
    await queryInterface.dropTable('organizations');
    await queryInterface.dropTable('users');
  },
};
