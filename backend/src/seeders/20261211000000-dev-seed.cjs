'use strict';

const { randomUUID } = require('crypto');
const bcrypt = require('bcrypt');

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const passwordHash = await bcrypt.hash('gHAg57_FajHf7eABg7', 12);

    const userId = randomUUID();
    const orgId = randomUUID();
    const projectId = randomUUID();
    const formId = randomUUID();
    const versionId = randomUUID();

    await queryInterface.bulkInsert('users', [{
      id: userId,
      uuid: randomUUID(),
      first_name: 'Yves',
      last_name: 'Bucana',
      email: 'yvart.pro@gmail.com',
      phone: null,
      password_hash: passwordHash,
      status: 'active',
      email_verified_at: now,
      last_login_at: null,
      created_at: now,
      updated_at: now,
    }]);

  async down(queryInterface) {
    await queryInterface.bulkDelete('users', { email: 'yvart.pro@gmail.com' }, {});
  },
};
