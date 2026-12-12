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
      email: 'admin@gmail.com',
      phone: null,
      password_hash: passwordHash,
      role: 'admin',
      status: 'active',
      email_verified_at: now,
      last_login_at: null,
      created_at: now,
      updated_at: now,
    }])
},
  async down(queryInterface) {
    await queryInterface.bulkDelete('users', { email: 'admin@gmail.com' }, {});
  },
};
