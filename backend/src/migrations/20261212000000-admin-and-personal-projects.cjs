'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const userColumns = await queryInterface.describeTable('users');
    if (!userColumns.role) {
      await queryInterface.addColumn('users', 'role', {
        type: Sequelize.ENUM('user', 'admin'), allowNull: false, defaultValue: 'user',
      });
    }
    // Keep the existing FK definition. Re-declaring REFERENCES during MySQL
    // CHANGE can rebuild the table and fail against the existing FK metadata.
    await queryInterface.changeColumn('projects', 'organization_id', {
      type: Sequelize.CHAR(36), allowNull: true,
    });
    // Preserve the existing development admin account as a platform administrator.
    await queryInterface.bulkUpdate('users', { role: 'admin' }, { email: 'admin@collect.com' });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn('projects', 'organization_id', {
      type: Sequelize.CHAR(36), allowNull: false,
    });
    const userColumns = await queryInterface.describeTable('users');
    if (userColumns.role) await queryInterface.removeColumn('users', 'role');
  },
};
