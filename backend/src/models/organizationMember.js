export default (sequelize, DataTypes) => {
  const OrganizationMember = sequelize.define(
    'OrganizationMember',
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      organization_id: { type: DataTypes.CHAR(36), allowNull: false },
      user_id: { type: DataTypes.CHAR(36), allowNull: false },
      role: { type: DataTypes.ENUM('owner', 'administrator', 'researcher', 'investigator'), allowNull: false, defaultValue: 'investigator' },
      status: { type: DataTypes.ENUM('active', 'invited', 'suspended'), allowNull: false, defaultValue: 'active' },
      joined_at: { type: DataTypes.DATE, allowNull: true },
    },
    { tableName: 'organization_members', underscored: true },
  );

  OrganizationMember.associate = (models) => {
    OrganizationMember.belongsTo(models.Organization, { foreignKey: 'organization_id', as: 'organization' });
    OrganizationMember.belongsTo(models.User, { foreignKey: 'user_id', as: 'user' });
  };

  return OrganizationMember;
};
