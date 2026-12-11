export default (sequelize, DataTypes) => {
  const Project = sequelize.define(
    'Project',
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      uuid: { type: DataTypes.CHAR(36), allowNull: false, unique: true },
      organization_id: { type: DataTypes.CHAR(36), allowNull: false },
      owner_id: { type: DataTypes.CHAR(36), allowNull: false },
      name: { type: DataTypes.STRING(200), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: true },
      objectives: { type: DataTypes.TEXT, allowNull: true },
      status: { type: DataTypes.ENUM('draft', 'active', 'paused', 'completed', 'archived'), allowNull: false, defaultValue: 'draft' },
      start_date: { type: DataTypes.DATEONLY, allowNull: true },
      end_date: { type: DataTypes.DATEONLY, allowNull: true },
    },
    { tableName: 'projects', underscored: true },
  );

  Project.associate = (models) => {
    Project.belongsTo(models.Organization, { foreignKey: 'organization_id', as: 'organization' });
    Project.belongsTo(models.User, { foreignKey: 'owner_id', as: 'owner' });
    Project.hasMany(models.ProjectMember, { foreignKey: 'project_id', as: 'members' });
    Project.hasMany(models.Form, { foreignKey: 'project_id', as: 'forms' });
    Project.hasMany(models.Submission, { foreignKey: 'project_id', as: 'submissions' });
  };

  return Project;
};
