export default (sequelize, DataTypes) => {
  const User = sequelize.define(
    'User',
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      uuid: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      first_name: { type: DataTypes.STRING(100), allowNull: false },
      last_name: { type: DataTypes.STRING(100), allowNull: false },
      email: { type: DataTypes.STRING(190), allowNull: false, unique: true, validate: { isEmail: true } },
      phone: { type: DataTypes.STRING(40), allowNull: true },
      password_hash: { type: DataTypes.STRING(255), allowNull: false },
      role: { type: DataTypes.ENUM('user', 'admin'), allowNull: false, defaultValue: 'user' },
      status: { type: DataTypes.ENUM('active', 'inactive', 'suspended'), allowNull: false, defaultValue: 'active' },
      email_verified_at: { type: DataTypes.DATE, allowNull: true },
      last_login_at: { type: DataTypes.DATE, allowNull: true },
    },
    {
      tableName: 'users',
      underscored: true,
      defaultScope: { attributes: { exclude: ['password_hash'] } },
      scopes: { withPassword: { attributes: {} } },
    },
  );

  User.associate = (models) => {
    User.hasMany(models.Organization, { foreignKey: 'created_by', as: 'ownedOrganizations' });
    User.hasMany(models.OrganizationMember, { foreignKey: 'user_id', as: 'memberships' });
    User.hasMany(models.Project, { foreignKey: 'owner_id', as: 'ownedProjects' });
    User.hasMany(models.ProjectMember, { foreignKey: 'user_id', as: 'projectMemberships' });
    User.hasMany(models.Submission, { foreignKey: 'submitted_by', as: 'submissions' });
  };

  User.prototype.toSafeJSON = function toSafeJSON() {
    const { password_hash, ...rest } = this.get({ plain: true });
    return rest;
  };

  return User;
};
