export default (sequelize, DataTypes) => {
  const Organization = sequelize.define(
    'Organization',
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      uuid: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      name: { type: DataTypes.STRING(200), allowNull: false },
      slug: { type: DataTypes.STRING(200), allowNull: false, unique: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      created_by: { type: DataTypes.CHAR(36), allowNull: false },
    },
    { tableName: 'organizations', underscored: true },
  );

  Organization.associate = (models) => {
    Organization.belongsTo(models.User, { foreignKey: 'created_by', as: 'creator' });
    Organization.hasMany(models.OrganizationMember, { foreignKey: 'organization_id', as: 'members' });
    Organization.hasMany(models.Project, { foreignKey: 'organization_id', as: 'projects' });
  };

  return Organization;
};
