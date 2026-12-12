'use strict';

const { randomUUID } = require('crypto');
const bcrypt = require('bcrypt');

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const passwordHash = await bcrypt.hash('password', 12);

    const userId = randomUUID();
    const orgId = randomUUID();
    const projectId = randomUUID();
    const formId = randomUUID();
    const versionId = randomUUID();

    await queryInterface.bulkInsert('users', [{
      id: userId,
      uuid: randomUUID(),
      first_name: 'Admin',
      last_name: 'User',
      email: 'admin@collect.com',
      phone: null,
      password_hash: passwordHash,
      role: 'admin',
      status: 'active',
      email_verified_at: now,
      last_login_at: null,
      created_at: now,
      updated_at: now,
    }]);

    await queryInterface.bulkInsert('organizations', [{
      id: orgId,
      uuid: randomUUID(),
      name: 'Demo Organization',
      slug: 'demo-organization',
      description: 'Seed organization for local development',
      created_by: userId,
      created_at: now,
      updated_at: now,
    }]);

    await queryInterface.bulkInsert('organization_members', [{
      id: randomUUID(),
      organization_id: orgId,
      user_id: userId,
      role: 'owner',
      status: 'active',
      joined_at: now,
      created_at: now,
      updated_at: now,
    }]);

    await queryInterface.bulkInsert('projects', [{
      id: projectId,
      uuid: randomUUID(),
      organization_id: orgId,
      owner_id: userId,
      name: 'Demo Household Survey',
      description: 'Sample project created by the development seed.',
      objectives: 'Demonstrate the dynamic form and offline collection workflow.',
      status: 'active',
      start_date: '2026-01-01',
      end_date: null,
      created_at: now,
      updated_at: now,
    }]);

    await queryInterface.bulkInsert('project_members', [{
      id: randomUUID(),
      project_id: projectId,
      user_id: userId,
      role: 'manager',
      assigned_at: now,
      created_at: now,
      updated_at: now,
    }]);

    await queryInterface.bulkInsert('forms', [{
      id: formId,
      uuid: randomUUID(),
      project_id: projectId,
      created_by: userId,
      title: 'Household Registration',
      description: 'Demo dynamic form',
      status: 'published',
      latest_version_id: null,
      published_version_id: null,
      created_at: now,
      updated_at: now,
    }]);

    const definition = {
      title: 'Household Registration',
      version: 1,
      sections: [
        {
          title: 'Household',
          fields: [
            { key: 'household_head', label: 'Household head name', type: 'text', required: true },
            { key: 'members_count', label: 'Number of members', type: 'number', required: true, validation: { min: 1, max: 50 } },
            { key: 'has_electricity', label: 'Has electricity?', type: 'boolean', required: true },
            { key: 'water_source', label: 'Main water source', type: 'select', required: false, options: [
              { label: 'Tap', value: 'tap' },
              { label: 'Well', value: 'well' },
              { label: 'River', value: 'river' },
              { label: 'Other', value: 'other' }
            ] }
          ]
        }
      ]
    };

    await queryInterface.bulkInsert('form_versions', [{
      id: versionId,
      uuid: randomUUID(),
      form_id: formId,
      version_number: 1,
      status: 'published',
      definition: JSON.stringify(definition),
      checksum: null,
      published_at: now,
      created_by: userId,
      created_at: now,
      updated_at: now,
    }]);

    await queryInterface.bulkUpdate('forms', {
      latest_version_id: versionId,
      published_version_id: versionId,
      updated_at: now,
    }, { id: formId });
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('submissions', null, {});
    await queryInterface.bulkDelete('sync_logs', null, {});
    await queryInterface.bulkDelete('project_form_assignments', null, {});
    await queryInterface.bulkDelete('devices', null, {});
    await queryInterface.bulkDelete('forms', { title: 'Household Registration' }, {});
    await queryInterface.bulkDelete('projects', { name: 'Demo Household Survey' }, {});
    await queryInterface.bulkDelete('organizations', { slug: 'demo-organization' }, {});
    await queryInterface.bulkDelete('users', { email: 'admin@collect.com' }, {});
  },
};
